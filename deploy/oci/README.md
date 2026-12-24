# Triển khai TheLiems trên Oracle Cloud Always Free (Ubuntu ARM64)

Cấu hình triển khai giữ nguyên **100% kiến trúc hiện tại** của TheLiems (Next.js 16 + MySQL 8.0 `83` bảng + Persistent Uploads + Messenger/Stranger Chat SSE + TheLiems AI + Caddy HTTPS tự động cho `theliems.blog`) với chi phí **\$0/tháng**.

## 1. Xác minh giới hạn Oracle Cloud Always Free (2026) & Tương thích ARM64

- **Ampere A1 ARM64 (VM.Standard.A1.Flex):** **2 OCPUs + 12 GB RAM** miễn phí vĩnh viễn cho tài khoản Free Tier mới (1.500 OCPU-giờ & 9.000 GB-giờ/tháng — *tuyệt đối không tạo vượt 2 OCPU / 12 GB RAM để tránh bị dừng hoặc tính phí*).
- **Block Storage:** Tổng tối đa **200 GB** (khuyến nghị đặt Boot Volume **100 GB** — dư chỗ cho OS + Docker + MySQL + `uploads/` + backup 14 ngày).
- **Băng thông ra (Egress):** **10 TB/tháng** miễn phí.
- **Home Region:** Bắt buộc tạo VM ở **Home Region** đã chọn lúc đăng ký (nên chọn **Singapore `ap-singapore-1`**).
- **Chính sách Idle VM:** Oracle có thể thu hồi VM Always Free nếu CPU < 20% liên tục 7 ngày trên tài khoản Free không nâng PAYG (luôn duy trì backup định kỳ và tải về máy local khi cần).
- **Tương thích `linux/arm64`:**
  - [`Dockerfile`](../../Dockerfile): `node:24-bookworm-slim` (multi-arch `linux/arm64` glibc) + `sharp@0.35.5` cài binary ARM64 gốc trong container.
  - `mysql:8.0`: ảnh chính thức hỗ trợ `linux/arm64/v8`.
  - `caddy:2-alpine`: ảnh chính thức hỗ trợ `linux/arm64`, `flush_interval -1` không buffer SSE/streaming.

## 2. Cấu trúc thư mục trên VPS (`/opt/theliems`)

```text
/opt/theliems/
├── .env.production          # Biến môi trường thật (chmod 600, KHÔNG commit Git)
├── app/                     # Git clone nhánh `main` của repository
├── data/
│   ├── mysql/               # MySQL 8.0 persistent data
│   ├── uploads/             # Toàn bộ ảnh/media (mount vào /app/uploads, UID 1000)
│   └── caddy/               # Chứng chỉ HTTPS Let's Encrypt
└── backups/                 # Backup tự động hàng ngày (DB + uploads + SHA-256)
```

## 3. Cài đặt lần đầu trên Ubuntu 24.04 ARM64

```bash
# 1. Cập nhật hệ thống và cài Docker Engine + Docker Compose v2
sudo apt-get update && sudo apt-get upgrade -y
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker

# 2. Mở tường lửa nội bộ Ubuntu (cùng với OCI Security List cổng 22, 80, 443)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save || true

# 3. Chuẩn bị thư mục và clone nhánh `main`
sudo mkdir -p /opt/theliems/{data/mysql,data/uploads,data/caddy/data,data/caddy/config,backups}
sudo chown -R "$USER:$USER" /opt/theliems
git clone --branch main https://github.com/nguyenhuynhhuuduc/Rivanda.git /opt/theliems/app
chmod +x /opt/theliems/app/deploy/oci/scripts/*.sh

# 4. Tạo file biến môi trường sản phẩm (KHÔNG đưa lên Git)
cp /opt/theliems/app/deploy/oci/.env.production.example /opt/theliems/.env.production
chmod 600 /opt/theliems/.env.production
nano /opt/theliems/.env.production
# Sinh secret mới bằng: openssl rand -hex 32 (cho SESSION_SECRET, AUTH_OTP_HMAC_SECRET, AUTH_RATE_LIMIT_HMAC_SECRET, BACKUP_ENCRYPTION_KEY, DB_PASSWORD, MYSQL_ROOT_PASSWORD)
# Lưu ý: lưu bản sao ngoại tuyến của BACKUP_ENCRYPTION_KEY trong Password Manager để có thể giải mã backup khi đổi máy.
```

## 4. Chuyển Database (`83` bảng) & Uploads từ máy Local lên VPS

1. Khởi động MySQL trước trên VPS:
   ```bash
   cd /opt/theliems/app
   docker compose -f deploy/oci/docker-compose.yml --env-file /opt/theliems/.env.production up -d mysql
   ```
2. Từ máy Windows local (`D:\personal-site`), tạo dump sạch của `personal_site` và nén `uploads/`, sau đó `scp` lên `/opt/theliems/backups/initial-migration/` trên VPS.
3. Trên VPS, nạp bằng script chuẩn:
   ```bash
   /opt/theliems/app/deploy/oci/scripts/restore.sh /opt/theliems/backups/initial-migration --confirm-restore
   ```
4. Build và khởi chạy toàn bộ stack:
   ```bash
   /opt/theliems/app/deploy/oci/scripts/deploy.sh
   ```

## 5. Thiết lập Backup tự động hàng ngày (Cron)

```bash
(crontab -l 2>/dev/null; echo "0 3 * * * /opt/theliems/app/deploy/oci/scripts/backup.sh >> /opt/theliems/backups/cron.log 2>&1") | crontab -
```

## 6. Tự động Deploy từ GitHub `main`

Workflow [`.github/workflows/deploy-oci.yml`](../../.github/workflows/deploy-oci.yml) chạy `tsc --noEmit` + bộ test bảo mật, sau đó SSH vào VPS gọi `deploy.sh` mỗi khi push lên `main`.

Cần tạo 1 cặp SSH key riêng cho deploy (`ssh-keygen -t ed25519 -f oci_deploy_key -N ""`), thêm public key vào `~/.ssh/authorized_keys` trên VPS, và khai báo 4 GitHub Repository Secrets (Settings → Secrets and variables → Actions):

- `OCI_HOST`: IP public của VPS Oracle Cloud.
- `OCI_USER`: `ubuntu` (user mặc định của Ubuntu trên OCI).
- `OCI_SSH_KEY`: Nội dung private key `oci_deploy_key`.
- `OCI_SSH_PORT`: `22` (tùy chọn, mặc định `22`).

*(Chưa cấu hình `OCI_HOST` thì job deploy sẽ tự bỏ qua an toàn, không làm đỏ CI).*

## 7. Trỏ DNS `theliems.blog` (chỉ làm sau khi test VPS xong)

- Tạo bản ghi DNS `A`:
  - `@` (`theliems.blog`) → `<IP_PUBLIC_OCI>`
  - `www` (`www.theliems.blog`) → `<IP_PUBLIC_OCI>`
- Caddy tự động cấp chứng chỉ HTTPS Let's Encrypt trong vòng 30–60 giây.
- Cập nhật Google Cloud Console → OAuth Authorized Redirect URI: `https://theliems.blog/api/auth/google/callback`.
