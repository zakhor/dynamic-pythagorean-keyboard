# Dynamic Pythagorean Keyboard

移動ピタゴラス音律（3-limit）の比で演奏できる、ブラウザ用の鍵盤です。

A browser keyboard that plays with relative Pythagorean (3-limit) ratios.

## 使い方

1. 自前サーバーで `index.html` を配信して開く
2. 鍵盤をクリック（初回操作で Audio が開始します）
3. クリック操作または `QAZWSXEDCRFVTGBYHNUJMIK,O` で演奏

## Notes

- 12平均律の鍵盤配置だが、発音は移動ピタゴラス比（3-limit）
- 鍵盤範囲は A を中心に上下 1oct（-12..+12）
- Tone.js を CDN で読み込みます
- 音色は Instrument / Osc / Synth / Filter / FX で切り替え可能
