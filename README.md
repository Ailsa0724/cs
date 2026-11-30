# Arena Strike

一款使用 Three.js 製作的 3D 第一人稱射擊網頁原型。進入 Kenney Mini Shop 迷你商店，利用貨架與冷凍櫃作掩體，擊敗所有機器人並存活。

## 操作方式

### 桌機
- `W`, `A`, `S`, `D`：移動
- 滑鼠：瞄準
- 滑鼠左鍵：射擊
- `Shift`：衝刺
- `Esc`：暫停並釋放滑鼠

### 手機
- 左側虛擬搖桿：移動
- 右側畫面：瞄準
- `射擊` 按鈕：開火
- `Esc`：暫停（若有外接鍵盤）

## 執行方式

需要網路連線載入 Three.js CDN，並透過本機網頁伺服器載入 GLB 模型。可使用 VS Code Live Server，或在專案資料夾執行 `python -m http.server 8000`，再開啟 `http://localhost:8000`。不需要安裝套件或建置專案。

## 功能

- Kenney Mini Shop 3D 商店場景，包含地板、牆面、商品陳列、冷凍櫃、收銀台與購物車
- 可阻擋移動與射擊的場景物件
- 三台會追擊並攻擊玩家的訓練機器人
- 射擊命中、生命值、勝負狀態與重新開始
- 桌機鍵鼠與基本手機觸控操作

## 技術與素材

- Three.js r128，透過 cdnjs CDN 載入
- Kenney Mini Shop 2.1 模型，授權與來源見 [assets/ASSETS.md](assets/ASSETS.md)
- 機器人與介面由程式繪製
