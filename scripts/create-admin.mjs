// Tạo tài khoản admin, nâng tài khoản có sẵn lên admin, hoặc đặt lại mật khẩu admin.
// Chạy: npm run create-admin   (cần Node 20.6 trở lên và file .env.local)
import mysql from "mysql2/promise";
import readline from "node:readline/promises";
import { randomBytes, randomUUID, scrypt } from "node:crypto";

// Phải giống tham số trong src/lib/password.ts
const N = 32768, R = 8, P = 1, KEYLEN = 64, MAXMEM = 64 * 1024 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashPassword(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM }, (err, key) => {
      if (err) return reject(err);
      resolve(`scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`);
    });
  });
}

async function promptNewPassword(rl, label = "Mật khẩu mới (8-128 ký tự): ") {
  const password = await hiddenQuestion(label);
  if (password.length < 8) throw new Error("Mật khẩu cần ít nhất 8 ký tự.");
  if (password.length > 128) throw new Error("Mật khẩu quá dài (tối đa 128 ký tự).");
  const confirm = await hiddenQuestion("Nhập lại mật khẩu: ");
  if (password !== confirm) throw new Error("Hai mật khẩu chưa khớp.");
  return password;
}

function hiddenQuestion(label) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Cần chạy trong terminal tương tác để nhập mật khẩu an toàn.");
  }
  return new Promise((resolve, reject) => {
    let value = "";
    const wasRaw = process.stdin.isRaw;
    const onData = (chunk) => {
      const text = String(chunk);
      for (const char of text) {
        if (char === "\u0003") {
          cleanup();
          reject(new Error("Đã hủy nhập mật khẩu."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u007f") {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };
    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(wasRaw ?? false);
      process.stdin.pause();
    };
    process.stdout.write(label);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
  });
}

async function ignoreMissingTable(task) {
  try {
    await task();
  } catch (err) {
    if (err?.code !== "ER_NO_SUCH_TABLE") throw err;
  }
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "personal_site",
});

try {
  const email = (await rl.question("Email admin: ")).trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 255) {
    throw new Error("Email không hợp lệ.");
  }

  const [rows] = await pool.execute(
    "SELECT id, role, is_active FROM users WHERE email = ? LIMIT 1",
    [email]
  );

  if (rows.length > 0) {
    const user = rows[0];
    const answer = (
      await rl.question(
        `Tài khoản ${email} đã tồn tại (role: ${user.role}). Đặt lại mật khẩu mới? (y/N): `
      )
    ).trim().toLowerCase();

    if (answer === "y" || answer === "yes") {
      const password = await promptNewPassword(rl);
      const passwordHash = await hashPassword(password);
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute(
          "UPDATE users SET role = 'admin', password_hash = ? WHERE id = ?",
          [passwordHash, user.id]
        );
        await ignoreMissingTable(() =>
          connection.execute(
            "UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL",
            [user.id]
          )
        );
        await ignoreMissingTable(() =>
          connection.execute(
            "UPDATE auth_session_registry SET revoked_at = CURRENT_TIMESTAMP(6), revocation_reason = 'admin_cli_reset' WHERE user_id = ? AND revoked_at IS NULL",
            [user.id]
          )
        );
        await ignoreMissingTable(() =>
          connection.execute("DELETE FROM login_attempts WHERE email = ?", [email])
        );
        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
      console.log(`Đã đặt lại mật khẩu và đảm bảo quyền admin cho ${email}.`);
    } else {
      await pool.execute("UPDATE users SET role = 'admin' WHERE id = ?", [user.id]);
      console.log(`Đã nâng tài khoản ${email} lên admin (mật khẩu giữ nguyên).`);
    }

    if (Number(user.is_active) === 0) {
      console.warn("Lưu ý: Tài khoản này đang bị khóa (is_active = 0) nên chưa thể đăng nhập.");
    }
  } else {
    const lastName = (await rl.question("Họ: ")).trim();
    const firstName = (await rl.question("Tên: ")).trim();
    if (!firstName) throw new Error("Cần nhập tên.");
    const password = await promptNewPassword(rl, "Mật khẩu (8-128 ký tự): ");
    await pool.execute(
      "INSERT INTO users (id, email, password_hash, first_name, last_name, role) VALUES (?, ?, ?, ?, ?, 'admin')",
      [randomUUID(), email, await hashPassword(password), firstName, lastName]
    );
    console.log(`Đã tạo admin ${email}.`);
  }
} catch (err) {
  console.error("Lỗi:", err.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
