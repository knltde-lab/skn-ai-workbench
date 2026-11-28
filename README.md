# SKN Electronic | 车载配件 B2B AI 客户管理与跟进工作台

> **Shenzhen SKN Electronic Co., Ltd** 专属外贸客户全生命周期跟进看板与智能营销工作台。
> 基于 **Cloudflare Workers Static Assets** 架构设计，支持连接 GitHub 仓库实现 `git push` 自动触发 CI/CD 部署至 `*.workers.dev`。

## 当前部署状态（已配置完成）

- **线上地址**：https://skn-carplay-workbench.jyc-crm.workers.dev
- **GitHub 仓库**：https://github.com/knltde-lab/skn-ai-workbench
- **Cloudflare Account ID**：`b1049b5c8041560b3f5a060465f9e373`
- **GitHub Actions Secrets**：已配置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`
- **CI/CD**：`git push origin main` 自动触发构建与部署（工作流固定 Node.js 22 + Wrangler 4.169.0，以兼容 Workers Static Assets）
- **访问控制**：密码保护已启用，密码以 Cloudflare Worker Secret `APP_PASSWORD` 存储（不在代码/仓库中）；登录签发 30 天有效的 HttpOnly 签名 Cookie。核心配置 `run_worker_first: true` 确保静态资源也走 Worker 认证。
- **云端备份**：客户数据自动备份到 Cloudflare KV（`SKN_BACKUP`），数据变更 1.5 秒后自动同步；提供「立即备份 / 恢复」按钮。

### 登录密码管理

密码不在代码里，通过 Cloudflare Secret 管理。更换密码：

```bash
cd /Users/yingzi/.gemini/antigravity/scratch/skn-ai-workbench
echo '你的新密码' | npx wrangler secret put APP_PASSWORD
```

（更换后所有已登录会话需重新输入新密码。）

### 数据备份与恢复说明

- 每次新建/编辑/删除客户，数据先存浏览器 localStorage，随后自动同步到云端 KV；
- 换设备或清缓存后打开网址，登录成功会自动从云端恢复数据；
- 也可点顶部「↩️ 恢复」手动拉取云端最新备份；
- 「📤 导出 CSV」仍可随时导出本地文件二次留存。

---

## 一、系统核心业务功能

1. **12 核心字段数据字典与智能建档**
   - 包含：客户名称、官网域名、层级标签、当前阶段、产品线、邮箱、WhatsApp、初联日期、计划成交天数、成交日期、实际使用天数、下次动作、提醒日期。
2. **严格查重引擎 (无邮箱查重)**
   - 算法固化为：`Normalized(公司名) + Normalized(官网域名)`。
   - 自动剔除企业后缀（Inc/Ltd/GmbH/LLC/Corp 等）与二级/协议路径，彻底杜绝外贸公共邮箱误判及撞单冲突。
3. **6 组客户层级 SOP 频次管控**
   - 订单客户 (2次邮件/1-2次电话/月)
   - 样品单客户 (3-4次邮件/2次电话/月)
   - 行业精准大客户 (3次邮件/3次电话/月)
   - A 级客户 (4次邮件/2次电话/月)
   - B 级客户 (4次邮件/月)
   - C 级客户 (4次邮件/月群发)
4. **5 阶段销售漏斗看板与停留超时预警**
   - 包含原 10 个业务节点映射，设定超时预警：
     - 阶段 1：关键人突破（> 7 天预警）
     - 阶段 2：需求与方案对齐（> 15 天预警）
     - 阶段 3：立项打样与锁单（> 20 天预警）
     - 阶段 4：签约与定金执行（> 10 天预警）
     - 阶段 5：验货交割与尾款（> 7 天预警）
5. **SOP 自动化待办与三级预警流转**
   - 报价未回 ≥ 5 天、寄样满 3 天、沉睡 ≥ 30 天自动派发待办。
   - 三级预警：一级黄灯（超期 1-2 天）、二级橙灯（超期 3-5 天抄送主管）、三级红灯（超期 >5 天主管介入/公海流转）。
6. **周期复盘与 180 天公海预警池**
   - 实际成交天数 = 成交日期 − 初联日期，对比计划天数计算方差与成因归因。
   - 识别初联超过 180 天未成交客户，标红归入长周期公海预警池。
7. **按产品线维度统计 (车载专用框 vs CarPlay 智能盒)**
   - 独立核算询盘数、回复率、寄样率及最终成单率。
8. **内置 AI 决策与话术助手 (以德国 James Miller 为标准模板)**
   - 一键输出：判断卡点、唯一动作、英文话术（严格限制在 100 词内，带中文翻译）、下次跟进日期、CTA（邮件主题 + WhatsApp 首句）。

---

## 二、本地快速预览与验证

在项目根目录下执行以下命令即可启动本地预览：

```bash
# 启动本地服务
npm run preview
# 或直接在浏览器中打开 dist/index.html 文件
```
访问地址：`http://localhost:8080`

---

## 三、部署到 Cloudflare Workers Static Assets (`*.workers.dev`)

### 方案 A：通过 GitHub Actions 自动化持续部署 (推荐)

项目已内置 `.github/workflows/deploy.yml` 自动化工作流。只需将代码推送到 GitHub，每次提交即可自动部署到 `*.workers.dev`：

#### 步骤 1：新建 GitHub 仓库并推送代码
```bash
cd /Users/yingzi/.gemini/antigravity/scratch/skn-ai-workbench
git init
git add .
git commit -m "feat: initial release of SKN B2B AI Workbench"
git branch -M main
git remote add origin https://github.com/<你的GitHub用户名>/<你的仓库名>.git
git push -u origin main
```

#### 步骤 2：配置 Cloudflare API 密钥至 GitHub Secrets
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)；
2. 点击右上角头像 ➜ **My Profile (我的个人资料)** ➜ **API Tokens** ➜ **Create Token**；
3. 选择 **Edit Cloudflare Workers** 模板，生成 Token；
4. 同时在 Workers & Pages 首页右侧记录下你的 **Account ID (账户 ID)**；
5. 进入 GitHub 仓库 ➜ **Settings** ➜ **Secrets and variables** ➜ **Actions** ➜ **New repository secret**：
   - 添加名称为 `CLOUDFLARE_API_TOKEN`，值为上述生成的 Token；
   - 添加名称为 `CLOUDFLARE_ACCOUNT_ID`，值为你的 Cloudflare 账户 ID。

完成上述设置后，后续任何 `git push` 将自动触发 GitHub Actions 编译并秒级发布至你的 `https://skn-carplay-workbench.<你的子域名>.workers.dev`！

---

### 方案 B：本地 Wrangler CLI 直接部署

如果本地已登录 Cloudflare CLI：
```bash
# 安装/调用 wrangler 登录
npx wrangler login

# 一键部署 Static Assets
npm run deploy
```
控制台将直接打印部署成功后的分配地址：
`https://skn-carplay-workbench.<your-subdomain>.workers.dev`
