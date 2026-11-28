# 畢業專題

## 專案簡介

（請在這裡補上專題題目、目標與使用的技術）

## 成員

- ryanchiang
- （組員）

## 開發環境

（請補上需要的執行環境，例如 Python 3.12 / Node.js 20 等）

## 協作流程

兩個人同時改同一份程式碼時，照以下流程走最不容易衝突：

```powershell
# 1. 第一次把專案抓下來
git clone <這個 repo 的網址>

# 2. 每次開始做事前，先把別人的更新拉下來
git pull

# 3. 開一條自己的分支來做功能
git checkout -b feature/功能名稱

# 4. 做完後存檔並推上去
git add .
git commit -m "說明這次改了什麼"
git push -u origin feature/功能名稱
```

推上去之後到 GitHub 開 Pull Request，請對方看過再合併進 `main`。

### 幾個小提醒

- 不要兩個人同時改同一個檔案，開工前先說一聲。
- `git pull` 之前先把手上的修改 commit 起來，不然容易出錯。
- 不要把帳號密碼、API key 寫進程式碼裡；放進 `.env`（已被 `.gitignore` 排除）。
