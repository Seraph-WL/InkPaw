// Private pairing and chat, in the same language order as catalog.js.
'use strict';
window.InkPartnerCatalog = `
把连接码私下发给好友，对方点击“加入邀请”即可。|Send this private code to your friend and ask them to select Join invitation.|友だちにこのコードを個別に送り、「招待に参加」を選んでもらってください。|把連線碼私下發給好友，對方點選“加入邀請”即可。|친구에게 이 코드를 비공개로 보내고 초대 참여를 누르라고 알려 주세요.
无法打开本地连接。|Could not open the local connection.|ローカル接続を開始できませんでした。|無法開啟本地連線。|로컬 연결을 열 수 없어요.
好友连接超时，请重新邀请。|Connection timed out. Create a new invitation.|接続がタイムアウトしました。新しい招待を作成してください。|好友連線超時，請重新邀請。|친구 연결 시간이 초과됐어요. 다시 초대하세요.
好友联机|Join a friend|友だちとつなぐ|好友連線|친구와 연결
连接码含房间密钥，请只发给邀请的人。联机仅分享猫咪动作，可另选共享“正在打字”状态。|The invitation contains the room key. Send it only to your friend. Share cat actions and optional typing activity.|招待コードには部屋の鍵が含まれます。招待する相手だけに送ってください。共有するのは猫の動作と、任意でオンにできる入力中の状態です。|連線碼含房間金鑰，請只發給邀請的人。連線僅分享貓咪動作，可另選共享“正在打字”狀態。|초대 코드에 방 열쇠가 들어 있어요. 초대한 사람에게만 보내세요. 연결하면 펫 동작만 공유하며 원하면 입력 중 상태도 공유할 수 있어요.
局域网邀请地址（多网卡时可指定 IPv4）|LAN invitation address (optional IPv4 for multiple interfaces)|LANの招待アドレス（複数のネットワークを使う場合はIPv4を指定）|區域網邀請地址（多網絡卡時可指定 IPv4）|로컬 네트워크 초대 주소 (네트워크 카드가 여러 개면 IPv4 지정 가능)
请输入有效的 IPv4 地址，或留空自动选择。|Enter a valid IPv4 address or leave blank for automatic selection.|有効なIPv4アドレスを入力してください。空欄の場合は自動で選択します。|請輸入有效的 IPv4 地址，或留空自動選擇。|올바른 IPv4 주소를 입력하거나 비워 두면 자동으로 선택해요.
跨网络连接（可选）|Across networks (optional)|ネットワークをまたぐ接続（任意）|跨網路連線（可選）|다른 네트워크에 연결 (선택)
同一局域网可留空。跨网可填写自己的 STUN 或 TURN 地址；受限网络通常需要 TURN。|Leave blank on a local network. Add your STUN or TURN server to cross networks. Restricted networks usually need TURN.|同じLAN内では空欄で使えます。別のネットワークにはご自身のSTUNまたはTURNを設定してください。通信制限がある場合は通常TURNが必要です。|同一區域網可留空。跨網可填寫自己的 STUN 或 TURN 地址；受限網路通常需要 TURN。|같은 네트워크에서는 비워 두세요. 다른 네트워크에서는 직접 STUN 또는 TURN 주소를 입력할 수 있어요. 제한된 네트워크에서는 보통 TURN이 필요해요.
STUN / TURN 地址|STUN / TURN URL|STUN / TURNアドレス|STUN / TURN 地址|STUN / TURN 주소
TURN 用户名|TURN username|TURNユーザー名|TURN 使用者名稱|TURN 사용자 이름
TURN 密码|TURN password|TURNパスワード|TURN 密碼|TURN 비밀번호
收到的邀请码或回应|Received invitation or reply|受け取った招待または返信|收到的邀請碼或回應|받은 초대 또는 응답
创建邀请|Create invitation|招待を作成|建立邀請|초대 만들기
加入邀请|Join invitation|招待に参加|加入邀請|초대 참여
应用回应|Apply reply|返信を適用|應用回應|응답 적용
断开|Disconnect|切断|斷開|연결 끊기
发给好友的连接码|Code to send to your friend|友だちに送る接続コード|發給好友的連線碼|친구에게 보낼 연결 코드
复制连接码|Copy code|コードをコピー|複製連線碼|코드 복사
正在打字|Typing|入力中|正在打字|입력 중
探头|Peek|顔をのぞかせる|探頭|고개 내밀기
伸懒腰|Stretch|伸びをする|伸懶腰|기지개 켜기
眯眼|Squint|目を細める|眯眼|실눈 뜨기
打哈欠|Yawn|あくび|打哈欠|하품하기
同步“正在打字”（每两秒最多一次）|Share typing activity (at most once every two seconds)|入力中の状態を共有（2秒に最大1回）|同步“正在打字”（每兩秒最多一次）|입력 중 상태 공유 (2초에 최대 한 번)
未联机|Offline|オフライン|未連線|오프라인
已连接|Connected|接続済み|已連線|연결됨
好友已断开，可重新邀请。|Disconnected. Create a new invitation to reconnect.|友だちとの接続が切れました。新しい招待で再接続できます。|好友已斷開，可重新邀請。|친구의 연결이 끊겼어요. 다시 초대하세요.
连接失败。请检查网络或配置 TURN 后重试。|Connection failed. Check your network or configure TURN.|接続できません。ネットワークまたはTURNの設定を確認してください。|連線失敗。請檢查網路或配置 TURN 後重試。|연결 실패. 네트워크를 확인하거나 TURN을 설정한 뒤 다시 시도하세요.
把连接码发给好友，再粘贴对方的回应。|Send the code to your friend, then paste their reply.|コードを友だちに送り、返ってきた返信を貼り付けてください。|把連線碼發給好友，再貼上對方的回應。|연결 코드를 친구에게 보내고 답장을 붙여 넣으세요.
把回应码发给邀请方。|Send your reply code back to the inviter.|参加の返信コードを招待した相手に送ってください。|把回應碼發給邀請方。|초대한 사람에게 응답 코드를 보내세요.
正在连接好友…|Connecting to your friend…|友だちに接続中…|正在連線好友…|친구에게 연결 중…
连接码无效或类型不符。|Invalid code or incorrect code type.|接続コードが無効か、種類が異なります。|連線碼無效或型別不符。|연결 코드가 올바르지 않거나 유형이 달라요.
当前浏览器组件不支持 WebRTC 联机。|This browser engine does not support WebRTC.|このブラウザエンジンはWebRTCに対応していません。|目前瀏覽器元件不支援 WebRTC 連線。|이 브라우저는 WebRTC 연결을 지원하지 않아요.
请填写有效的 STUN / TURN 地址。|Enter a valid STUN / TURN URL.|有効なSTUN / TURNアドレスを入力してください。|請填寫有效的 STUN / TURN 地址。|올바른 STUN 또는 TURN 주소를 입력하세요.
未获得可用地址。请检查局域网权限，或配置 TURN 后重试。|No connection address available. Check local network access or configure TURN.|接続先を取得できません。ローカルネットワークへのアクセスを確認するか、TURNを設定してください。|未獲得可用地址。請檢查區域網權限，或配置 TURN 後重試。|사용할 수 있는 주소가 없어요. 로컬 네트워크 권한을 확인하거나 TURN을 설정하고 다시 시도하세요.
连接失败，请检查连接码和网络。|Connection failed. Check the code and network.|接続できません。コードとネットワークを確認してください。|連線失敗，請檢查連線碼和網路。|연결 실패. 연결 코드와 네트워크를 확인하세요.
AI 伙伴|AI companion|AIパートナー|AI 夥伴|AI 친구
只发送在这里提交的对话。服务地址、密钥和聊天记录仅在本次应用会话内使用。|Only messages submitted here are sent. Connection settings, the key and this chat stay in the current session.|ここで送信した会話だけを送ります。接続設定、キー、会話はアプリの今回のセッション内でのみ使用します。|只傳送在這裡提交的對話。服務地址、金鑰和聊天記錄僅在本次應用會話內使用。|여기에 입력해 전송한 대화만 보내요. 서비스 주소, 키와 대화 기록은 현재 앱 세션에서만 사용해요.
兼容服务的完整对话地址|Chat completions endpoint|互換サービスのチャットエンドポイント|相容服務的完整對話地址|호환 서비스의 전체 채팅 주소
模型名称|Model name|モデル名|模型名稱|모델 이름
密钥（按服务需要填写）|API key (if required)|APIキー（必要な場合）|金鑰（按服務需要填寫）|API 키 (필요한 경우)
向伙伴提问|Message your companion|パートナーへのメッセージ|向夥伴提問|친구에게 질문하기
发送|Send|送信|傳送|보내기
清空对话|Clear chat|会話を消去|清空對話|대화 지우기
你|You|あなた|你|나
伙伴|Companion|パートナー|夥伴|친구
远程服务使用 HTTPS；本机服务可使用 HTTP。|Use HTTPS for a remote service or HTTP for localhost.|外部サービスにはHTTPSを使用してください。ローカルサービスにはHTTPも使えます。|遠端服務使用 HTTPS；本機服務可使用 HTTP。|원격 서비스에는 HTTPS를 사용하세요. 로컬에서는 HTTP도 사용할 수 있어요.
请检查模型名称和密钥。|Check the model name and API key.|モデル名とAPIキーを確認してください。|請檢查模型名稱和金鑰。|모델 이름과 키를 확인하세요.
请在桌面应用内使用 AI 伙伴。|Open the desktop app to chat.|チャットはデスクトップアプリで開いてください。|請在桌面應用內使用 AI 夥伴。|데스크톱 앱에서 AI 친구와 대화하세요.
正在等待伙伴回复…|Waiting for a reply…|パートナーの返信を待っています…|正在等待夥伴回覆…|친구의 답변을 기다리는 중…
服务未返回支持长度的文本答复。|The provider did not return a supported text response.|対応する長さのテキスト返信をサービスから受信できませんでした。|服務未返回支援長度的文字答覆。|서비스에서 지원하는 길이의 텍스트 답변을 보내지 않았어요.
未能完成请求，请检查服务配置后重试。|Request failed. Check the provider settings and retry.|リクエストを完了できませんでした。設定を確認してやり直してください。|未能完成請求，請檢查服務配置後重試。|요청 실패. 서비스 설정을 확인한 뒤 다시 시도하세요.
好友 · {action}|Friend · {action}|友だち · {action}|好友 · {action}|친구 · {action}
服务返回 {status}，请检查地址、模型和密钥。|{status} from provider. Check the endpoint, model and key.|サービスから{status}が返されました。URL、モデル、キーを確認してください。|服務返回 {status}，請檢查地址、模型和金鑰。|서비스 응답 {status}. 주소와 모델, 키를 확인하세요.
`;
