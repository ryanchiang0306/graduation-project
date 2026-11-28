# 協作規則

成員為 **ryanchiang 與 LJLiu**。LJLiu 是目前確認的組員名稱／代稱，GitHub 帳號與 collaborator 邀請狀態另行確認。有疑問先開 issue,不要先改。

---

## 1. 誰可以改什麼

| 區域 | 擁有者 | 改動規則 |
|---|---|---|
| `core/` | **共用** | 必須開 PR,**對方 review 通過**才能合併 |
| `web/src/ui/` | **共用** | 同上 |
| `web/src/views/`、前後端共用通訊與型別 | **共用** | 同上 |
| `tests/` 的共用測試、`tools/` | **共用** | 同上；各自協定測試由各自負責 |
| `docs/10-contract.md` | **共用** | 同上。凍結後改動要在檔案底部的變更紀錄留一列 |
| `docs/20-ui-guide.md` | **共用** | 同上 |
| `protocols/cluster_dual_chain/` | ryanchiang | 自己決定,仍走 PR |
| `web/src/protocols/cluster_dual_chain/` | ryanchiang | 同上 |
| `protocols/<協定B>/` | LJLiu | 自己決定,仍走 PR；資料夾名稱待協定定案 |
| `web/src/protocols/<協定B>/` | LJLiu | 同上 |
| `.github/`、CI、`.env.example` | **共用** | 開 PR + 對方 review |
| `references/`、`posters/`、共用計畫與展示文件 | **共用** | 兩人維護；修改共用要求或正式成果走 PR + 對方 review |

**鐵則:不准改對方的協定資料夾。** 需要對方配合 → 開 issue tag 他。

> 分支保護是否可用取決於 GitHub 方案與 repository 可見性，是否生效還取決於實際設定；本次未核實遠端設定。參見 [GitHub 官方說明](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)。CI 通過本身不代表已強制禁止直接 push 或自行合併。

---

## 2. 分支

```
main                        # 只透過 PR 進；目前為文件與骨架，尚無可跑應用程式
feat/<誰>/<主題>            # 新功能
fix/<誰>/<主題>             # 修 bug
docs/<誰>/<主題>            # 只改文件
```

例:`feat/ryanchiang/substrate-measure`、`fix/ljliu/protocol-b`。分支中的代稱不代表 GitHub 帳號已確認。

- **不要直接 commit 到 `main`**
- 分支活超過 3 天就該合併或拆小
- 合併後刪掉分支

## 3. Commit 訊息

用 Conventional Commits:

```
feat: 加入 substrate 投影測量
fix: 修正 CHECK 鏈 control bit 更新順序
docs: 補上封包契約的 Eve tap 章節
refactor: 把張量積抽到 qmath
test: 加入理想情況金鑰一致性測試
chore: 更新 CI 設定
```

- 第一行 ≤ 72 字,用中文沒問題
- 為什麼改比改了什麼重要 → 寫在內文
- 一個 commit 一件事。不要「修了一堆東西」

## 4. 每天的動作

開工前:

```powershell
git checkout main
git pull --rebase origin main
git checkout -b feat/ryanchiang/某個主題
```

收工前:

```powershell
git add .
git commit -m "feat: ..."
git push -u origin feat/ryanchiang/某個主題
```

然後到 GitHub 開 PR。

## 5. PR 規則

- 標題同 Commit 格式
- 內文用 `.github/PULL_REQUEST_TEMPLATE.md` 的格式填
- **動到共用區 → 一定要 request review**,等對方按 approve
- 只動自己協定 → 可以自己 merge,但 PR 還是要開(口試要拿紀錄)
- CI 紅燈不准合併

## 6. 不准進 git 的東西

下列是提交規則；`.gitignore` 已排除環境設定與常見產物，但不會自動識別每份文件的版權或個資，提交前仍須檢查：

- 未確認可散布的第三方論文原文 → 放組內雲端，只記錄來源連結。自有草稿、校方格式與表單可存 `references/`；正式成果放 `posters/`。含個資的表單僅供組內使用
- `.env`(只有 `.env.example` 進 git)
- `node_modules/`、`.venv/`、build 產物
- 任何 API key、密碼、學校內網的機敏設定

不小心 commit 了機密 → **立刻說**,不要自己 force push 蓋掉,要一起處理。

## 7. 衝突怎麼辦

- 衝突在**自己的協定資料夾** → 自己解
- 衝突在**共用區** → 兩人一起看,不要單方面決定
- 解不掉就先 `git rebase --abort`,開 issue 討論

## 8. 環境設定

目前尚未建立 `requirements.txt` 與 `web/package.json`。以下是階段 1 建立清單後的預定流程；依賴檔案不存在時不能安裝。前端需一併提交 `package-lock.json` 供 CI 的 `npm ci` 使用。

```powershell
# 後端
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 前端
cd web
npm install
```

複製 `.env.example` 成 `.env` 再改成自己的 IP:

```powershell
Copy-Item .env.example .env
```
