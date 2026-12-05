// Offline Chinese, English and Japanese strings for private pairing and chat.
'use strict';
window.InkPartnerCatalog = `
把连接码私下发给好友，对方点击“加入邀请”即可。|Send this private code to your friend and ask them to select Join invitation.|友だちにこのコードを個別に送り、「招待に参加」を選んでもらってください。
无法打开本地连接。|Could not open the local connection.|ローカル接続を開始できませんでした。
好友连接超时，请重新邀请。|Connection timed out. Create a new invitation.|接続がタイムアウトしました。新しい招待を作成してください。
好友联机|Join a friend|友だちとつなぐ
连接码含房间密钥，请只发给邀请的人。联机仅分享猫咪动作，可另选共享“正在打字”状态。|The invitation contains the room key. Send it only to your friend. Share cat actions and optional typing activity.|招待コードには部屋の鍵が含まれます。招待する相手だけに送ってください。共有するのは猫の動作と、任意でオンにできる入力中の状態です。
局域网邀请地址（多网卡时可指定 IPv4）|LAN invitation address (optional IPv4 for multiple interfaces)|LANの招待アドレス（複数のネットワークを使う場合はIPv4を指定）
请输入有效的 IPv4 地址，或留空自动选择。|Enter a valid IPv4 address or leave blank for automatic selection.|有効なIPv4アドレスを入力してください。空欄の場合は自動で選択します。
跨网络连接（可选）|Across networks (optional)|ネットワークをまたぐ接続（任意）
同一局域网可留空。跨网可填写自己的 STUN 或 TURN 地址；受限网络通常需要 TURN。|Leave blank on a local network. Add your STUN or TURN server to cross networks. Restricted networks usually need TURN.|同じLAN内では空欄で使えます。別のネットワークにはご自身のSTUNまたはTURNを設定してください。通信制限がある場合は通常TURNが必要です。
STUN / TURN 地址|STUN / TURN URL|STUN / TURNアドレス
TURN 用户名|TURN username|TURNユーザー名
TURN 密码|TURN password|TURNパスワード
收到的邀请码或回应|Received invitation or reply|受け取った招待または返信
创建邀请|Create invitation|招待を作成
加入邀请|Join invitation|招待に参加
应用回应|Apply reply|返信を適用
断开|Disconnect|切断
发给好友的连接码|Code to send to your friend|友だちに送る接続コード
复制连接码|Copy code|コードをコピー
正在打字|Typing|入力中
探头|Peek|顔をのぞかせる
伸懒腰|Stretch|伸びをする
眯眼|Squint|目を細める
打哈欠|Yawn|あくび
同步“正在打字”（每两秒最多一次）|Share typing activity (at most once every two seconds)|入力中の状態を共有（2秒に最大1回）
未联机|Offline|オフライン
已连接|Connected|接続済み
好友已断开，可重新邀请。|Disconnected. Create a new invitation to reconnect.|友だちとの接続が切れました。新しい招待で再接続できます。
连接失败。请检查网络或配置 TURN 后重试。|Connection failed. Check your network or configure TURN.|接続できません。ネットワークまたはTURNの設定を確認してください。
把连接码发给好友，再粘贴对方的回应。|Send the code to your friend, then paste their reply.|コードを友だちに送り、返ってきた返信を貼り付けてください。
把回应码发给邀请方。|Send your reply code back to the inviter.|参加の返信コードを招待した相手に送ってください。
正在连接好友…|Connecting to your friend…|友だちに接続中…
连接码无效或类型不符。|Invalid code or incorrect code type.|接続コードが無効か、種類が異なります。
当前浏览器组件不支持 WebRTC 联机。|This browser engine does not support WebRTC.|このブラウザエンジンはWebRTCに対応していません。
请填写有效的 STUN / TURN 地址。|Enter a valid STUN / TURN URL.|有効なSTUN / TURNアドレスを入力してください。
未获得可用地址。请检查局域网权限，或配置 TURN 后重试。|No connection address available. Check local network access or configure TURN.|接続先を取得できません。ローカルネットワークへのアクセスを確認するか、TURNを設定してください。
连接失败，请检查连接码和网络。|Connection failed. Check the code and network.|接続できません。コードとネットワークを確認してください。
AI 伙伴|AI companion|AIパートナー
只发送在这里提交的对话。服务地址、密钥和聊天记录仅在本次应用会话内使用。|Only messages submitted here are sent. Connection settings, the key and this chat stay in the current session.|ここで送信した会話だけを送ります。接続設定、キー、会話はアプリの今回のセッション内でのみ使用します。
兼容服务的完整对话地址|Chat completions endpoint|互換サービスのチャットエンドポイント
模型名称|Model name|モデル名
密钥（按服务需要填写）|API key (if required)|APIキー（必要な場合）
向伙伴提问|Message your companion|パートナーへのメッセージ
发送|Send|送信
清空对话|Clear chat|会話を消去
你|You|あなた
伙伴|Companion|パートナー
远程服务使用 HTTPS；本机服务可使用 HTTP。|Use HTTPS for a remote service or HTTP for localhost.|外部サービスにはHTTPSを使用してください。ローカルサービスにはHTTPも使えます。
请检查模型名称和密钥。|Check the model name and API key.|モデル名とAPIキーを確認してください。
请在桌面应用内使用 AI 伙伴。|Open the desktop app to chat.|チャットはデスクトップアプリで開いてください。
正在等待伙伴回复…|Waiting for a reply…|パートナーの返信を待っています…
服务未返回支持长度的文本答复。|The provider did not return a supported text response.|対応する長さのテキスト返信をサービスから受信できませんでした。
未能完成请求，请检查服务配置后重试。|Request failed. Check the provider settings and retry.|リクエストを完了できませんでした。設定を確認してやり直してください。
好友 · {action}|Friend · {action}|友だち · {action}
服务返回 {status}，请检查地址、模型和密钥。|{status} from provider. Check the endpoint, model and key.|サービスから{status}が返されました。URL、モデル、キーを確認してください。
`;
