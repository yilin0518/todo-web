# 阿里云服务器部署指南（ECS / 轻量应用服务器通用）

本指南带你通过 Docker 在阿里云服务器上部署多用户版 **轻待办（QingTodo）**，让你和朋友都能通过浏览器随时注册账号、独立管理各自的待办事项。

---

## 第一步：在阿里云控制台放行 `3000` 端口

* **云服务器 ECS**：进入实例详情 -> **安全组** -> **管理规则** -> **入方向** -> **手动添加**：
  * 协议类型：`自定义 TCP`
  * 端口范围：`3000/3000`
  * 授权对象：`0.0.0.0/0`
  * 描述：`轻待办`
* **轻量应用服务器**：进入实例详情 -> **安全 -> 防火墙** -> **添加规则**：放行 TCP `3000`。

---

## 第二步：将代码上传到服务器

### 方式 A：直接从本机 PowerShell 上传（推荐，不受服务器访问 GitHub 影响）

在本地 Windows PowerShell 执行（把 `<你的公网IP>` 替换为服务器公网 IP）：

```powershell
cd d:\projects\todo-web
tar --exclude=node_modules --exclude=dist --exclude=data --exclude=.env -czf ..\todo-web.tar.gz .
scp ..\todo-web.tar.gz root@<你的公网IP>:/root/
```

然后 SSH 登录服务器并解压：

```powershell
ssh root@<你的公网IP>
```

在服务器执行：

```bash
mkdir -p /opt/todo-web && tar -xzf /root/todo-web.tar.gz -C /opt/todo-web && cd /opt/todo-web
```

### 方式 B：通过 GitHub 仓库拉取

将 `d:\projects\todo-web` 推送到你的 GitHub 仓库，然后在服务器执行 `git clone` 到 `/opt/todo-web`。

---

## 第三步：配置环境变量

在服务器 `/opt/todo-web` 目录下创建 `.env`：

```bash
cp .env.example .env
sed -i "s/^SESSION_SECRET=.*/SESSION_SECRET=$(openssl rand -hex 32)/" .env
nano .env
```

常见可选项：

```env
PORT=3000
# true = 任何人可注册；false = 关闭新用户注册
ALLOW_REGISTRATION=true
# 留空 = 开放注册；填写自定义字符串 = 需要输入邀请码才能注册（推荐只给朋友用时开启）
INVITE_CODE=
SESSION_SECRET=上面自动生成的64位随机密钥
COOKIE_SECURE=auto
DATA_DIR=/app/data
```

---

## 第四步：安装 Docker 并一键启动

如果服务器尚未安装 Docker（Ubuntu / Debian）：

```bash
curl -fsSL https://get.docker.com | sh -s -- --mirror Aliyun
systemctl enable --now docker
```

启动服务：

```bash
cd /opt/todo-web
docker compose up -d --build
```

查看运行状态：

```bash
docker compose ps
docker compose logs --tail=30
```

看到 `Starting multi-user server on http://0.0.0.0:3000` 即启动成功！

直接在手机或电脑浏览器打开：
```text
http://<你的公网IP>:3000
```
点击 **「注册新账号」** 即可创建各自独立的账号和密码开始使用。

---

## 第五步：开启 GitHub Pages，通过你的 GitHub 网址访问

仓库里已经准备好了极简入口页 `docs/index.html`，配置完成后你和朋友可以直接通过 `https://<你的GitHub用户名>.github.io/<仓库名>/` 进入你的阿里云待办：

1. **填写你的阿里云公网 IP**：
   打开 `docs/index.html`，找到 `SERVER_URL` 一行，把 `YOUR_ECS_IP` 替换为你的真实 ECS 公网 IP：
   ```js
   const SERVER_URL = 'http://47.xxx.xxx.xxx:3000';
   ```
2. **推送代码到 GitHub**：
   在本地 PowerShell 执行（先在 GitHub 网页新建一个公开或私有仓库，免费账号使用 GitHub Pages 需选 **Public 公开仓库**）：
   ```powershell
   cd d:\projects\todo-web
   git init
   git add .
   git commit -m "feat: qingtodo multi-user web app"
   git branch -M main
   git remote add origin https://github.com/<你的GitHub用户名>/todo-web.git
   git push -u origin main
   ```
   > 安全提示：`.env` 和 `data/` 已被 `.gitignore` 忽略，**不会**把你的密钥或数据库传到公开仓库。
3. **在 GitHub 开启 Pages**：
   * 打开你的 GitHub 仓库页面 -> 点击顶部 **Settings** -> 左侧 **Pages**。
   * 在 **Build and deployment -> Branch** 下拉框选择 **`main`**，文件夹选择 **`/docs`**，点击 **Save**。
   * 等待约 30～60 秒刷新页面，即可看到你的专属网址：
     ```text
     https://<你的GitHub用户名>.github.io/todo-web/
     ```
   * 以后如果更换了服务器（比如 3 个月试用期满换用 300 元学生券的新服务器），**只需在 GitHub 网页直接编辑 `docs/index.html` 改一下新 IP**，这个 GitHub 入口网址完全不用变！

---

## 第六步：日常维护与进阶建议

### 1. 修改配置（例如之后想加上邀请码或关闭注册）
编辑 `/opt/todo-web/.env` 后，执行：
```bash
docker compose up -d
```

### 2. 数据备份
* 每位用户都可以在网页侧边栏底部点击「下载」导出自己的 JSON 备份。
* 全站 SQLite 数据库保存在 `/opt/todo-web/data/todo.db`，重启或重新构建容器均不会丢失数据。

### 3. 可选：绑定域名 + 自动 HTTPS
如果后续你绑定了已备案域名，可用 **Caddy** 自动申请 HTTPS 证书并反代到 `127.0.0.1:3000`：
```caddyfile
todo.example.com {
    reverse_proxy 127.0.0.1:3000
}
```
开启 HTTPS 后，手机浏览器还可启用完整 PWA「添加到主屏幕」体验。
