# 動画ポスター写真クレジット（assets/video/poster-*.jpg）

2026-12-10、ブランドデザイン規定 v1「おもちゃ箱」へのリニューアルに伴い、全10本のポスターを新世界観で作り直した（独立デザイン監査の指摘対応）。構成：カプセル原色のベタ塗り地／ゴシックの大見出し／黒帯に巨大数字の答え／下部に写真の帯（黒枠＋ハードシャドウ）。見出し・答え・補足は data/videos.json の実データ（title / answer / answerNote）のみから作成。写真の選定とクレジットは下表の従来仕様を踏襲し、クレジットは各ポスター最下部に焼き込み済み。合成スクリプトは ~/workspace/kidultia-tiktok/make_posters_v3.py。旧ポスターは ~/workspace/kidultia-site-v2-backup-daily/posters-20261210/ に保管。

2026-12-05、藤井さんの指示で動画ポスターを「上部タイポグラフィ＋下部にテーマ写真の帯」のデザインに改修。
写真は、使用条件が明記された公式発表画像か、Pexels（https://www.pexels.com）のフリー素材写真のみを使用。
選定基準は記事写真と同じ：特定のキャラクター商品・ブランドロゴが大きく写り込まない／テーマを想起させるイメージ写真であること。
クレジットは各ポスター下部に小さく焼き込み済み。合成スクリプトは ~/workspace/kidultia-tiktok/make_posters_v2.py。

| 動画ID | 写真の内容 | 出典 | 撮影者・権利 |
|---|---|---|---|
| v001 | セブン-イレブン×ちいかわ フェア公式キービジュアル | セブン-イレブン公式発表（2026-11-24）より。サイト内 assets/photos/sej-chiikawa-kv.jpg | ©nagano（発表の使用条件に従いクレジット表記） |
| v002 | 店頭に並ぶぬいぐるみ（テーマイメージ） | https://www.pexels.com/photo/20665610/ | quang vinh / Pexels |
| v003 | 赤いガムボールマシン（テーマイメージ） | https://www.pexels.com/photo/6708775/ | RDNE Stock project / Pexels |
| v004 | 本棚に並ぶぬいぐるみ（テーマイメージ） | https://www.pexels.com/photo/36873353/ | Nguyễn Tiến Thịnh / Pexels |
| v005 | 初代ゲームボーイ（30周年の原点を想起させるテーマイメージ。ポケモンの公式画像は広報事務局から使用を辞退されているため、商品・キャラ画像は使っていない） | https://www.pexels.com/photo/19658253/ | William Warby / Pexels |
| v006 | にじさんじ「Happiness Gifts ～ウィンターデート2026～」アクリルスタンド公式発表画像 | ANYCOLOR株式会社 公式プレスリリース（PR TIMES）より。サイト内 assets/photos/bf-p208.jpg | 画像提供：ANYCOLOR株式会社 |
| v007 | ホロライブ「墨彩の宵」アクリルスタンド公式発表画像 | 株式会社アニメイト公式サイト「オンリーショップ」ページより。サイト内 assets/photos/bf-p211.jpg | 画像提供：株式会社アニメイト |
| v008 | しゅごキャラ！ おすわりアクリルスタンド公式発表画像 | 株式会社ムービック・プロモートサービス 公式プレスリリース（PR TIMES）より。サイト内 assets/photos/bf-p214.jpg | 画像提供：株式会社ムービック・プロモートサービス |
| v009 | 魔法少女リリカルなのは アクリルスタンド（ウィンターバケーションver.）公式発表画像 | 株式会社カードラボ ゲーマーズ 公式プレスリリース（PR TIMES）より。サイト内 assets/photos/bf-p217.jpg | 画像提供：株式会社カードラボ |
- poster-yuhaku-total.jpg / yuhaku-total.mp4 KV: 株式会社Creative Plus公式発表画像（幽☆遊☆白書 アクリルスタンド）出典 https://prtimes.jp/main/html/rd/p/000000317.000074967.html （画像提供：株式会社Creative Plus、2026-12-09確認）
- poster-yancha-buddies-total.jpg / yancha-buddies-total.mp4 (v011): 公式発表画像（ANYCOLOR株式会社「YANCHA BUDDIES」箔押しアクリルスタンド発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000001703.000030865.html ）、クレジット「画像提供：ANYCOLOR株式会社」をポスター下部に焼き込み
- poster-azurlane-bisoku-total.jpg / azurlane-bisoku-total.mp4 (v012): 公式発表画像（株式会社A3「アズールレーン びそくぜんしんっ！にっ！！」アクリルスタンド発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000001291.000012048.html ）、クレジット「画像提供：株式会社A3」をポスター下部に焼き込み
- poster-azurlane-bisoku-choice.jpg / azurlane-bisoku-choice.mp4 (v013・型R2第1号): 公式発表画像（株式会社A3「アズールレーン びそくぜんしんっ！にっ！！」アクリルスタンド発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000001291.000012048.html ）、クレジット「画像提供：株式会社A3」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v17.py内蔵）
- poster-tenipuri-jf2027-choice.jpg / tenipuri-jf2027-choice.mp4 (v014・型R2・買い方比較): 公式発表画像（中外鉱業株式会社「新テニスの王子様 アクリルフィギュアスタンド JF2027代表スーツver.」発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000000916.000059072.html ）、クレジット「画像提供：中外鉱業株式会社」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v18.py内蔵）
- poster-nijisanji-standard10-choice.jpg / nijisanji-standard10-choice.mp4 (v015・型R2・買い方比較): 公式発表画像（ANYCOLOR株式会社「にじさんじ Standard Goods Vol.10 アクリルスタンド」発表画像、公式発表 https://www.anycolor.co.jp/news/kbuq32lmjtk ）、クレジット「画像提供：ANYCOLOR株式会社」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v19.py内蔵）
- poster-hamico-vv-choice.jpg / hamico-vv-choice.mp4 (v016・型R2・買う前の確認): 公式発表画像（株式会社ヴィレッジヴァンガードコーポレーション「はみこ なでれるダイカットクッション」発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000006451.000018131.html ）、クレジット「画像提供：株式会社ヴィレッジヴァンガードコーポレーション」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v20.py内蔵）
- poster-hunter-crouch-budget.jpg / hunter-crouch-budget.mp4 (v017・型R2・予算内で買う): 公式発表画像（株式会社arma bianca「HUNTER×HUNTER 描き下ろし crouch ver. トレーディングアクリルスタンド」発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000009941.000016064.html ）、クレジット「画像提供：株式会社arma bianca」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v21.py内蔵）
- poster-tokyocolorsonic-check.jpg / tokyocolorsonic-check.mp4 (v018・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社アニメイト「東京カラーソニック!! THE FINAL SESSION アクリルスタンド」発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000009366.000016756.html ）、クレジット「画像提供：株式会社アニメイト」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v22.py内蔵）
- poster-pacman-loveez-check.jpg / pacman-loveez-check.mp4 (v019・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社ClaN Entertainment「PAC-MAN×らぶいーず Tシャツ」発表画像、PR TIMES配信 https://animeanime.jp/release/prtimes/20261216/334874.html ）、クレジット「画像提供：株式会社ClaN Entertainment」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v23.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-jujutsu-kurunpop-check.jpg / jujutsu-kurunpop-check.mp4 (v020・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社バンダイ「呪術廻戦 死滅回游 くるんぽっぷ アクリルスタンド」発表画像、PR TIMES https://mantan-web.jp/prtimes/article/20261216prt00m200000338a.html ）、クレジット「画像提供：株式会社バンダイ」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v24.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-hololive-bokusai-check.jpg / hololive-bokusai-check.mp4 (v021・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社アニメイト「ホロライブ 墨彩の宵 ビッグアクリルスタンド」発表画像、PR TIMES https://prtimes.jp/main/html/rd/p/000009309.000016756.html ）、クレジット「画像提供：株式会社アニメイト」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v25.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-jojo-oraora-check.jpg / jojo-oraora-check.mp4 (v022・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社gumi「ジョジョの奇妙な冒険 オラオラオーバードライブ グッズ第5弾 アクリルスタンド」発表画像、PR TIMES https://news.infoseek.co.jp/article/prtimes_000000245_000042656/ ）、クレジット「画像提供：株式会社gumi」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v26.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-tengutosen-check.jpg / tengutosen-check.mp4 (v023・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社A3「天狗刀戦 アクリルスタンド」発表画像、PR TIMES配信 https://www.oricon.co.jp/pressrelease/3144811/ ）、クレジット「画像提供：株式会社A3」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v27.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-tetsuryo-check.jpg / tetsuryo-check.mp4 (v024・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社トミーテック『てつりょー！』アクリルスタンド発表画像、PR TIMES配信 https://www.zaikei.co.jp/releases/3776408/ ）、クレジット「画像提供：株式会社トミーテック」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v28.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-conan-check.jpg / conan-check.mp4 (v025・型R2・買う前の確認（検証軸）): 公式発表画像（ゼロジーアクト株式会社「名探偵コナン アクリルスタンドVol.36」発表画像、PR TIMES配信 https://mantan-web.jp/prtimes/article/20261223prt00m200000345a.html ）、クレジット「画像提供：ゼロジーアクト株式会社」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v29.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- poster-kon-check.jpg / kon-check.mp4 (v026・型R2・買う前の確認（検証軸）): 公式発表画像（株式会社arma bianca「けいおん！ Ani-Art aqua label 第3弾 BIGアクリルスタンド」発表画像、PR TIMES配信 https://mainichikirei.jp/prtimes/article/20261224prt00m100000368a.html ）、クレジット「画像提供：株式会社arma bianca」をポスター下部に焼き込み。ポスターはおもちゃ箱様式（make_v30.py内蔵）。実写の手は本回は未収録（使えるフリー動画素材の手配なし）。
- 2026-12-26 v027 銀魂チェック：写真＝株式会社アニメイト公式発表画像（PR TIMES配信画像、クレジット「画像提供：株式会社アニメイト」焼き込み／ポスター帯にも使用）。実写の手の素材は本日使用なし。
- 2026-12-27 v028 超かぐや姫チェック：写真＝株式会社アニメイト公式発表画像（PR TIMES配信画像、クレジット「画像提供：株式会社アニメイト」焼き込み／ポスター帯にも使用）。実写の手の素材は本日使用なし。

## v029 コナン予約チェック（2026-12-28）
- 写真：bf-p285.jpg（名探偵コナン ミニ色紙Vol.3 公式発表画像、画像提供：ゼロジーアクト株式会社）。ポスターのおもちゃ箱様式に使用。
- 実写の手：使える素材が無く未収録。

- v030 azurlane-popup-check: 写真＝株式会社A3公式発表画像（PR TIMES配信、画像提供：株式会社A3）assets/photos/bf-p288.jpg を使用。実写の手の素材は本日使用なし。

- v031 frieren-irasutoya-check: 写真＝株式会社イーディス公式発表画像（PR TIMES配信、画像提供：株式会社イーディス）assets/photos/bf-p291.jpg を使用。実写の手の素材は本日使用なし。

- v032 nijisanji-dual-edge-check: 写真＝ANYCOLOR株式会社公式発表画像（公式発表 https://www.anycolor.co.jp/news/bjgmd_dl7-a 、画像提供：ANYCOLOR株式会社）assets/photos/bf-p294.jpg を使用。実写の手の素材は本日使用なし。

- v033 sanrio-fortunes-check: 写真＝株式会社サンリオ公式サイト掲載画像（公式サイト https://www.sanrio.co.jp/news/goods/mx-secret-fortunes-202612/ 、画像提供：株式会社サンリオ）assets/photos/bf-p297.jpg を使用。実写の手の素材は本日使用なし。
