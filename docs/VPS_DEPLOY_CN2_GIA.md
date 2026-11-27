# 搬瓦工 CN2 GIA VPS 部署指南（Nginx + HTTPS）

适用于目标服务器：`45.62.114.95`（BandwagonHost CN2 GIA ECOMMERCE），托管纯静态站点 `https://www.lucianyang.cn/`。

## 1. 域名 DNS 解析
在域名服务商（阿里云 / 腾讯云 / Cloudflare 等）添加 A 记录（若走 CN2 GIA 直连，**不要**开启 Cloudflare 小云朵代理，选「仅 DNS」）：

| 记录类型 | 主机记录 | 记录值 |
| --- | --- | --- |
| `A` | `@` | `45.62.114.95` |
| `A` | `www` | `45.62.114.95` |

## 2. 服务器初始化（Ubuntu / Debian）
```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx rsync
sudo mkdir -p /var/www/lucianyang
sudo chown -R $USER:$USER /var/www/lucianyang
```

## 3. Nginx 站点配置
保存为 `/etc/nginx/sites-available/lucianyang.cn`：

```nginx
# 裸域 301 跳转至 www
server {
    listen 80;
    listen [::]:80;
    server_name lucianyang.cn;
    return 301 https://www.lucianyang.cn$request_uri;
}

server {
    listen 80;
    listen [::]:80;
    server_name www.lucianyang.cn;

    root /var/www/lucianyang;
    index index.html;

    # 开启 Gzip（bundle.js 330KB 压完约 75KB）
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_comp_level 6;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml font/woff2;

    # HTML 不缓存，确保每次发布立刻拿到最新 hash
    location = /index.html {
        add_header Cache-Control "no-cache, must-revalidate";
    }

    # dist/ 带 ?v=hash，配 1 年不可变缓存
    location /dist/ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # 字体长缓存
    location /fonts/ {
        expires 7d;
        add_header Cache-Control "public, max-age=604800, stale-while-revalidate=2592000";
    }

    # 图片 / 音频 / 视频（Nginx 原生支持 HTTP Range 206）
    location ~* ^/(images|videos|audio|models)/ {
        expires 1d;
        add_header Cache-Control "public, max-age=86400, stale-while-revalidate=604800";
    }

    # 单页入口兜底，禁止暴露构建脚本与隐藏目录
    location ~* ^/(\.|tools/|docs/|node_modules/|package|AGENTS\.md|vercel\.json) {
        return 404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

启用配置并申请免费 Let's Encrypt HTTPS 证书（自动升级 HTTP/2 与 HTTPS 跳转）：
```bash
sudo ln -sf /etc/nginx/sites-available/lucianyang.cn /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d lucianyang.cn -d www.lucianyang.cn --redirect
```

## 4. 本地一键同步发布
每次改完代码先在本地运行：
```bash
node tools/build.js
node tools/check-project.js
```
再同步静态文件到 VPS（排除开发文件与未用大源文件）：
```bash
rsync -avz --delete \
  --exclude '.git' \
  --exclude '.claude' \
  --exclude '.vercel' \
  --exclude 'node_modules' \
  --exclude 'docs' \
  --exclude 'tools' \
  --exclude 'images/works/_new2024' \
  --exclude 'fonts/空心晴宋体-v2.00/SkyHeartClearSerifSC-Regular.ttf' \
  --exclude 'package*.json' \
  --exclude 'AGENTS.md' \
  --exclude 'vercel.json' \
  ./ root@45.62.114.95:/var/www/lucianyang/
```
