/**
 * What `hana` says in its own words, in the four languages Hana speaks: the
 * terminal's language (`HANA_LANG`, else `LC_ALL`, `LC_MESSAGES`, `LANG`), else
 * English. A card's words come from the MCP server in the same language (the
 * client asks for it with `Accept-Language`); command names, flags and field
 * names stay English. Chinese keeps one space between Chinese and Latin text,
 * Japanese none, and Korean attaches its particles, as Hana's catalogs do.
 */

import { displayWidth, padEnd, wrap } from './width.js';

/** @typedef {'en' | 'zh' | 'ja' | 'ko'} CliLocale */

const EN = {
	usageIntro: "hana: Hana from your terminal, through Hana's MCP server.",
	usageNote:
		'A draft is named by its id or the start of it. --store <store> names the store for one command.',
	unknownCommand: 'No command "{command}". hana help lists them.',
	notSignedIn: 'Not signed in to {server}. Run hana login.',
	sessionEnded: 'Your sign-in to {server} has ended. Run hana login again.',
	signedInAs: 'Signed in to {server} as {who}.',
	signedOut: 'Signed out of {server}.',
	notSignedInAnywhere: 'Not signed in to {server}.',
	usingStore: 'Store: {store}',
	noStoreYet: 'No store chosen yet: hana use <store>.',
	openingBrowser: 'Opening your browser to sign in. If it does not open, visit:',
	visitToSignIn: 'Open this address in a browser, accept, and paste the code it shows:',
	pastePrompt: 'Code: ',
	waitingForBrowser: 'Waiting for the browser…',
	loginDeclined: 'The sign-in was declined: nothing was given to this terminal.',
	loginOtherRequest: 'The browser answered for another sign-in. Run hana login again.',
	loginNoCode: 'No code was given. Run hana login again.',
	callbackTitle: 'Signed in to Hana',
	callbackBody: 'You can close this tab and go back to the terminal.',
	callbackDeclined: 'The sign-in was declined. You can close this tab.',
	noStore: 'Choose a store first: hana use <store>, or --store <store>.',
	storeSet: 'Using {store}.',
	unknownStore: 'You have nothing at a store called "{store}". hana stores lists yours.',
	columnStore: 'Store',
	columnName: 'Name',
	columnYours: 'Yours',
	owner: 'owner',
	noStores: 'You have nothing at any store yet.',
	columnAction: 'Action',
	columnDoes: 'What it does',
	columnDraft: 'Draft',
	columnState: 'State',
	kindWrite: 'write',
	kindRead: 'read',
	draftSaved: 'Saved as draft {id}.',
	missingCount: '{count} to fill in.',
	nothingMissing: 'Nothing is missing: submit it with hana draft submit {id}.',
	inputRefused: 'Not saved: {message}',
	statusDone: 'Done: it is in force now.',
	madeId: 'What it made is {id}.',
	statusWaiting: 'Filed: it waits for whoever decides it.',
	statusFiled: 'Filed.',
	alreadyFiled: 'This draft was filed already.',
	discarded: 'Draft {id} dropped.',
	draftsNone: 'No draft waits at this store.',
	noSuchDraft: 'No draft at this store starts with "{id}".',
	severalDrafts: 'Several drafts start with "{id}": give more of it.',
	draftState: 'State: {state}',
	draftRequest: 'Its request: {status}',
	draftRefusal: 'Refused: {message}',
	draftInput: 'Input:',
	previewDecides: 'Who decides it',
	previewImpact: 'What it does to customers',
	previewNothing: 'Nothing it does reaches a customer.',
	previewNone: 'This action is filed in one step: there is nothing to preview.',
	leftAsItWas: 'Left as it was.',
	editHeader:
		'Draft {id} · {action}. Change its input, save and close; leave it as it is to change nothing.',
	newHeader:
		'A new draft of {action}. Fill in its input, save and close; leave it empty to save nothing.',
	columnTitle: 'Title',
	columnKind: 'Kind',
	stateWaiting: 'waiting to be submitted',
	stateDone: 'submitted',
	stateFailed: 'refused',
	stateRemoved: 'removed',
	stateDiscarded: 'dropped',
	gateOpen: 'in force once submitted',
	gateReview: 'waits for {count} reviewer(s)',
	gateClosed: 'not yours to file',
	impactRegistrations: 'Registrations it ends or moves: {count}',
	impactCustomers: 'Their people: {count}',
	impactMoney: 'Money given back: {amounts}',
	impactBalanceMoney: 'Money put back on passes: {amounts}',
	impactUnits: 'Units put back on passes: {count}',
	impactNotices: 'People told: {count}',
	rowWas: 'Was {value}',
	rowMissing: 'Missing: {why}',
	refused: 'Refused: {message}',
	unreachable: 'Could not reach {server}: {message}',
	unknownAction: 'No action "{action}" at Hana. hana actions lists them.',
	mcpReady: 'Hana MCP for {server} on stdio. Stop with Ctrl-D.'
};

/** @typedef {keyof typeof EN} WordKey */

/** @type {Record<CliLocale, Record<WordKey, string>>} */
const WORDS = {
	en: EN,
	zh: {
		usageIntro: 'hana：在终端里用 Hana，经由 Hana 的 MCP 服务器。',
		usageNote: '草稿用它的 id 或 id 的开头来指。--store <店> 只给一条命令指定店。',
		unknownCommand: '没有「{command}」这个命令。hana help 会列出全部命令。',
		notSignedIn: '还没有登录 {server}。请运行 hana login。',
		sessionEnded: '你在 {server} 的登录已经失效。请再运行一次 hana login。',
		signedInAs: '已用 {who} 登录 {server}。',
		signedOut: '已退出 {server}。',
		notSignedInAnywhere: '没有登录 {server}。',
		usingStore: '店：{store}',
		noStoreYet: '还没有选店：hana use <店>。',
		openingBrowser: '正在打开浏览器登录。如果没有打开，请访问：',
		visitToSignIn: '在浏览器里打开这个地址，接受后把页面上的登录码粘贴到这里：',
		pastePrompt: '登录码：',
		waitingForBrowser: '正在等浏览器……',
		loginDeclined: '登录被拒绝了：这个终端什么也没拿到。',
		loginOtherRequest: '浏览器回答的是另一次登录。请再运行一次 hana login。',
		loginNoCode: '没有拿到登录码。请再运行一次 hana login。',
		callbackTitle: '已登录 Hana',
		callbackBody: '可以关掉这个标签页，回到终端了。',
		callbackDeclined: '登录被拒绝了。可以关掉这个标签页。',
		noStore: '先选一家店：hana use <店>，或者 --store <店>。',
		storeSet: '现在用 {store}。',
		unknownStore: '你在「{store}」这家店没有任何东西。hana stores 会列出你的店。',
		columnStore: '店',
		columnName: '名称',
		columnYours: '你的',
		owner: '店主',
		noStores: '你还没有在任何店里的东西。',
		columnAction: '动作',
		columnDoes: '做什么',
		columnDraft: '草稿',
		columnState: '状态',
		kindWrite: '写',
		kindRead: '读',
		draftSaved: '已存成草稿 {id}。',
		missingCount: '还缺 {count} 项。',
		nothingMissing: '不缺什么了：用 hana draft submit {id} 提交。',
		inputRefused: '没有保存：{message}',
		statusDone: '已完成：现在已经生效。',
		madeId: '它做出的是 {id}。',
		statusWaiting: '已提交：等决定它的人处理。',
		statusFiled: '已提交。',
		alreadyFiled: '这份草稿已经提交过了。',
		discarded: '已丢掉草稿 {id}。',
		draftsNone: '这家店没有等着的草稿。',
		noSuchDraft: '这家店没有以「{id}」开头的草稿。',
		severalDrafts: '有几份草稿都以「{id}」开头：请多写几位。',
		draftState: '状态：{state}',
		draftRequest: '它的请求：{status}',
		draftRefusal: '被拒绝：{message}',
		draftInput: '输入：',
		previewDecides: '谁来决定',
		previewImpact: '对客人的影响',
		previewNothing: '它做的事不涉及任何客人。',
		previewNone: '这个动作一步提交，没有可预览的。',
		leftAsItWas: '保持原样。',
		editHeader: '草稿 {id} · {action}。改它的输入，保存后关闭；不改就什么也不变。',
		newHeader: '新的 {action} 草稿。填好输入，保存后关闭；留空就什么也不存。',
		columnTitle: '标题',
		columnKind: '类型',
		stateWaiting: '等提交',
		stateDone: '已提交',
		stateFailed: '被拒绝',
		stateRemoved: '已移除',
		stateDiscarded: '已丢掉',
		gateOpen: '提交后立即生效',
		gateReview: '等 {count} 位审核人决定',
		gateClosed: '你不能提交它',
		impactRegistrations: '结束或改动的报名：{count} 个',
		impactCustomers: '涉及的人：{count} 位',
		impactMoney: '退回的钱：{amounts}',
		impactBalanceMoney: '退回到卡上的钱：{amounts}',
		impactUnits: '退回到卡上的次数：{count}',
		impactNotices: '会通知的人：{count} 位',
		rowWas: '原为：{value}',
		rowMissing: '还缺：{why}',
		refused: '被拒绝：{message}',
		unreachable: '连不上 {server}：{message}',
		unknownAction: 'Hana 没有「{action}」这个动作。hana actions 会列出全部动作。',
		mcpReady: '{server} 的 Hana MCP 已在 stdio 上。按 Ctrl-D 停止。'
	},
	ja: {
		usageIntro: 'hana：ターミナルからHanaを使います（HanaのMCPサーバー経由）。',
		usageNote: '下書きはidかその先頭で指定します。--store <店> は1つのコマンドだけ店を指定します。',
		unknownCommand: '「{command}」というコマンドはありません。hana helpで一覧を表示します。',
		notSignedIn: '{server}にサインインしていません。hana loginを実行してください。',
		sessionEnded: '{server}へのサインインが切れました。もう一度hana loginを実行してください。',
		signedInAs: '{who}として{server}にサインインしています。',
		signedOut: '{server}からサインアウトしました。',
		notSignedInAnywhere: '{server}にサインインしていません。',
		usingStore: '店：{store}',
		noStoreYet: 'まだ店を選んでいません：hana use <店>。',
		openingBrowser: 'サインインのためにブラウザを開きます。開かない場合は次のアドレスへ：',
		visitToSignIn: 'このアドレスをブラウザで開いて承諾し、表示されたコードを貼り付けてください：',
		pastePrompt: 'コード：',
		waitingForBrowser: 'ブラウザを待っています…',
		loginDeclined: 'サインインは辞退されました。このターミナルには何も渡っていません。',
		loginOtherRequest:
			'ブラウザは別のサインインに応答しました。もう一度hana loginを実行してください。',
		loginNoCode: 'コードを受け取れませんでした。もう一度hana loginを実行してください。',
		callbackTitle: 'Hanaにサインインしました',
		callbackBody: 'このタブを閉じて、ターミナルに戻ってください。',
		callbackDeclined: 'サインインは辞退されました。このタブを閉じてください。',
		noStore: '先に店を選んでください：hana use <店>、または --store <店>。',
		storeSet: '{store}を使います。',
		unknownStore: '「{store}」という店には何もありません。hana storesで一覧を表示します。',
		columnStore: '店',
		columnName: '名前',
		columnYours: 'あなた',
		owner: 'オーナー',
		noStores: 'まだどの店にも何もありません。',
		columnAction: 'アクション',
		columnDoes: '内容',
		columnDraft: '下書き',
		columnState: '状態',
		kindWrite: '書く',
		kindRead: '読む',
		draftSaved: '下書き{id}として保存しました。',
		missingCount: 'あと{count}項目。',
		nothingMissing: '足りないものはありません：hana draft submit {id}で提出できます。',
		inputRefused: '保存されませんでした：{message}',
		statusDone: '完了：もう有効です。',
		madeId: '作られたのは {id} です。',
		statusWaiting: '提出しました：決める人の判断を待っています。',
		statusFiled: '提出しました。',
		alreadyFiled: 'この下書きはもう提出されています。',
		discarded: '下書き{id}を破棄しました。',
		draftsNone: 'この店で待っている下書きはありません。',
		noSuchDraft: 'この店に「{id}」で始まる下書きはありません。',
		severalDrafts: '「{id}」で始まる下書きが複数あります。もう少し長く指定してください。',
		draftState: '状態：{state}',
		draftRequest: 'リクエスト：{status}',
		draftRefusal: '却下：{message}',
		draftInput: '入力：',
		previewDecides: '決める人',
		previewImpact: 'お客さまへの影響',
		previewNothing: 'お客さまに影響することはありません。',
		previewNone: 'このアクションは1回で提出されるため、プレビューはありません。',
		leftAsItWas: 'そのままにしました。',
		editHeader:
			'下書き{id} · {action}。入力を変更して保存し、閉じてください。そのままなら何も変わりません。',
		newHeader:
			'{action}の新しい下書き。入力を書いて保存し、閉じてください。空なら何も保存しません。',
		columnTitle: 'タイトル',
		columnKind: '種類',
		stateWaiting: '提出待ち',
		stateDone: '提出済み',
		stateFailed: '却下',
		stateRemoved: '削除済み',
		stateDiscarded: '破棄済み',
		gateOpen: '提出するとすぐ有効',
		gateReview: '{count}人のレビュー担当者を待ちます',
		gateClosed: 'あなたは提出できません',
		impactRegistrations: '終了・変更する申し込み：{count}件',
		impactCustomers: '対象の人：{count}人',
		impactMoney: '返金：{amounts}',
		impactBalanceMoney: 'パスに戻す金額：{amounts}',
		impactUnits: 'パスに戻す回数：{count}',
		impactNotices: '通知する人：{count}人',
		rowWas: '変更前：{value}',
		rowMissing: '未入力：{why}',
		refused: '却下：{message}',
		unreachable: '{server}に接続できません：{message}',
		unknownAction:
			'Hanaに「{action}」というアクションはありません。hana actionsで一覧を表示します。',
		mcpReady: '{server}のHana MCPをstdioで開きました。Ctrl-Dで終了します。'
	},
	ko: {
		usageIntro: 'hana: 터미널에서 Hana를 사용합니다(Hana의 MCP 서버를 통해).',
		usageNote:
			'초안은 id나 그 앞부분으로 지정합니다. --store <매장>은 명령 하나에만 매장을 지정합니다.',
		unknownCommand: '"{command}" 명령은 없습니다. hana help로 목록을 볼 수 있습니다.',
		notSignedIn: '{server}에 로그인하지 않았습니다. hana login을 실행하세요.',
		sessionEnded: '{server} 로그인이 만료되었습니다. hana login을 다시 실행하세요.',
		signedInAs: '{who}(으)로 {server}에 로그인했습니다.',
		signedOut: '{server}에서 로그아웃했습니다.',
		notSignedInAnywhere: '{server}에 로그인하지 않았습니다.',
		usingStore: '매장: {store}',
		noStoreYet: '아직 매장을 고르지 않았습니다: hana use <매장>.',
		openingBrowser: '로그인하려고 브라우저를 엽니다. 열리지 않으면 이 주소로 가세요:',
		visitToSignIn: '브라우저에서 이 주소를 열어 수락하고, 표시된 코드를 붙여 넣으세요:',
		pastePrompt: '코드: ',
		waitingForBrowser: '브라우저를 기다리는 중…',
		loginDeclined: '로그인을 거절했습니다. 이 터미널은 아무것도 받지 않았습니다.',
		loginOtherRequest: '브라우저가 다른 로그인에 응답했습니다. hana login을 다시 실행하세요.',
		loginNoCode: '코드를 받지 못했습니다. hana login을 다시 실행하세요.',
		callbackTitle: 'Hana에 로그인했습니다',
		callbackBody: '이 탭을 닫고 터미널로 돌아가세요.',
		callbackDeclined: '로그인을 거절했습니다. 이 탭을 닫으세요.',
		noStore: '먼저 매장을 고르세요: hana use <매장> 또는 --store <매장>.',
		storeSet: '{store}을(를) 사용합니다.',
		unknownStore: '"{store}" 매장에는 아무것도 없습니다. hana stores로 목록을 볼 수 있습니다.',
		columnStore: '매장',
		columnName: '이름',
		columnYours: '내 역할',
		owner: '소유자',
		noStores: '아직 어느 매장에도 아무것도 없습니다.',
		columnAction: '동작',
		columnDoes: '하는 일',
		columnDraft: '초안',
		columnState: '상태',
		kindWrite: '쓰기',
		kindRead: '읽기',
		draftSaved: '초안 {id}(으)로 저장했습니다.',
		missingCount: '{count}개 항목이 남았습니다.',
		nothingMissing: '빠진 것이 없습니다: hana draft submit {id}로 제출하세요.',
		inputRefused: '저장하지 않았습니다: {message}',
		statusDone: '완료: 이제 적용되었습니다.',
		madeId: '만들어진 것은 {id}입니다.',
		statusWaiting: '제출했습니다: 결정할 사람을 기다립니다.',
		statusFiled: '제출했습니다.',
		alreadyFiled: '이 초안은 이미 제출되었습니다.',
		discarded: '초안 {id}을(를) 버렸습니다.',
		draftsNone: '이 매장에서 기다리는 초안이 없습니다.',
		noSuchDraft: '이 매장에 "{id}"(으)로 시작하는 초안이 없습니다.',
		severalDrafts: '"{id}"(으)로 시작하는 초안이 여러 개입니다. 더 길게 적어 주세요.',
		draftState: '상태: {state}',
		draftRequest: '요청: {status}',
		draftRefusal: '거절됨: {message}',
		draftInput: '입력:',
		previewDecides: '결정하는 사람',
		previewImpact: '고객에게 미치는 영향',
		previewNothing: '고객에게 영향을 주는 일은 없습니다.',
		previewNone: '이 동작은 한 번에 제출되므로 미리 볼 것이 없습니다.',
		leftAsItWas: '그대로 두었습니다.',
		editHeader:
			'초안 {id} · {action}. 입력을 수정하고 저장한 뒤 닫으세요. 그대로 두면 아무것도 바뀌지 않습니다.',
		newHeader:
			'새 {action} 초안. 입력을 채우고 저장한 뒤 닫으세요. 비워 두면 아무것도 저장하지 않습니다.',
		columnTitle: '제목',
		columnKind: '종류',
		stateWaiting: '제출 대기',
		stateDone: '제출됨',
		stateFailed: '거절됨',
		stateRemoved: '삭제됨',
		stateDiscarded: '버림',
		gateOpen: '제출하면 바로 적용',
		gateReview: '검토자 {count}명을 기다립니다',
		gateClosed: '제출할 수 없습니다',
		impactRegistrations: '끝내거나 옮기는 신청: {count}건',
		impactCustomers: '대상자: {count}명',
		impactMoney: '환불: {amounts}',
		impactBalanceMoney: '패스로 돌려주는 금액: {amounts}',
		impactUnits: '패스로 돌려주는 횟수: {count}',
		impactNotices: '알림을 받는 사람: {count}명',
		rowWas: '이전: {value}',
		rowMissing: '빠짐: {why}',
		refused: '거절됨: {message}',
		unreachable: '{server}에 연결할 수 없습니다: {message}',
		unknownAction: 'Hana에 "{action}" 동작은 없습니다. hana actions로 목록을 볼 수 있습니다.',
		mcpReady: '{server}의 Hana MCP를 stdio로 열었습니다. Ctrl-D로 멈춥니다.'
	}
};

/**
 * The commands `hana help` lists, each with its syntax and what it does in
 * every language; laid out by `usageText` in columns of the terminal's width.
 *
 * @type {Record<CliLocale, ReadonlyArray<readonly [string, string]>>}
 */
const COMMANDS = {
	en: [
		[
			'hana login [--paste] [--server URL]',
			'Sign in in a browser (--paste: a terminal with no browser)'
		],
		['hana logout', 'Sign out here'],
		['hana status', 'Where you are signed in, and the store you use'],
		['hana stores', 'The stores you can act at'],
		['hana use <store>', 'Use a store for the commands after it'],
		['hana actions', 'What you can do at the store'],
		['hana read <read> [name=value ...]', 'Read something the store has'],
		[
			'hana draft new <action> [name=value ...] [--input FILE] [--edit] [--submit]',
			'Save an action as your draft (--submit files it now)'
		],
		['hana draft list', 'Your drafts at the store'],
		['hana draft show <id>', 'One draft and how far its request got'],
		['hana draft edit <id>', "Change a draft's input in your editor (YAML)"],
		['hana draft preview <id>', 'What submitting a draft would do'],
		['hana draft submit <id>', 'Submit a draft'],
		['hana draft discard <id>', 'Drop a draft'],
		['hana mcp', "Hana's MCP server on stdio, for a program on this computer"]
	],
	zh: [
		['hana login [--paste] [--server URL]', '在浏览器里登录（--paste：没有浏览器的终端）'],
		['hana logout', '在这里退出登录'],
		['hana status', '登录在哪里、正在用哪家店'],
		['hana stores', '你能办事的店'],
		['hana use <店>', '之后的命令都用这家店'],
		['hana actions', '你在这家店能做的事'],
		['hana read <读取> [名=值 ...]', '读取店里的东西'],
		[
			'hana draft new <动作> [名=值 ...] [--input 文件] [--edit] [--submit]',
			'把一个动作存成你的草稿（--submit 直接提交）'
		],
		['hana draft list', '你在这家店的草稿'],
		['hana draft show <id>', '一份草稿，和它的请求走到哪一步'],
		['hana draft edit <id>', '在编辑器里改草稿的输入（YAML）'],
		['hana draft preview <id>', '提交一份草稿会怎样'],
		['hana draft submit <id>', '提交一份草稿'],
		['hana draft discard <id>', '丢掉一份草稿'],
		['hana mcp', '在 stdio 上开 Hana 的 MCP，给这台电脑上的程序用']
	],
	ja: [
		[
			'hana login [--paste] [--server URL]',
			'ブラウザでサインイン（--paste：ブラウザのないターミナル）'
		],
		['hana logout', 'ここからサインアウト'],
		['hana status', 'サインイン先と使っている店'],
		['hana stores', '操作できる店'],
		['hana use <店>', '以降のコマンドでこの店を使う'],
		['hana actions', 'この店でできること'],
		['hana read <読み取り> [名前=値 ...]', '店の情報を読む'],
		[
			'hana draft new <アクション> [名前=値 ...] [--input ファイル] [--edit] [--submit]',
			'アクションを下書きとして保存（--submitですぐ提出）'
		],
		['hana draft list', 'この店のあなたの下書き'],
		['hana draft show <id>', '下書きと、そのリクエストの進み具合'],
		['hana draft edit <id>', 'エディターで下書きの入力を変更（YAML）'],
		['hana draft preview <id>', '下書きを提出するとどうなるか'],
		['hana draft submit <id>', '下書きを提出'],
		['hana draft discard <id>', '下書きを破棄'],
		['hana mcp', 'このコンピューターのプログラム向けにstdioでHanaのMCPを開く']
	],
	ko: [
		['hana login [--paste] [--server URL]', '브라우저로 로그인(--paste: 브라우저가 없는 터미널)'],
		['hana logout', '여기서 로그아웃'],
		['hana status', '로그인한 곳과 사용 중인 매장'],
		['hana stores', '작업할 수 있는 매장'],
		['hana use <매장>', '이후 명령에 이 매장을 사용'],
		['hana actions', '이 매장에서 할 수 있는 일'],
		['hana read <읽기> [이름=값 ...]', '매장 정보를 읽기'],
		[
			'hana draft new <동작> [이름=값 ...] [--input 파일] [--edit] [--submit]',
			'동작을 초안으로 저장(--submit은 바로 제출)'
		],
		['hana draft list', '이 매장의 내 초안'],
		['hana draft show <id>', '초안 하나와 그 요청의 진행 상황'],
		['hana draft edit <id>', '편집기에서 초안의 입력을 수정(YAML)'],
		['hana draft preview <id>', '초안을 제출하면 일어날 일'],
		['hana draft submit <id>', '초안 제출'],
		['hana draft discard <id>', '초안 버리기'],
		['hana mcp', '이 컴퓨터의 프로그램을 위해 stdio로 Hana MCP를 열기']
	]
};

/** The terminal's language among Hana's, else English. @param {Record<string, string | undefined>} env @returns {CliLocale} */
export function cliLocale(env) {
	const named = env.HANA_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG || '';
	const base = named.toLowerCase().split(/[_.@-]/)[0];
	return base === 'zh' || base === 'ja' || base === 'ko' ? base : 'en';
}

/**
 * The sayer of one language: a word with its `{placeholders}` filled.
 *
 * @param {CliLocale} locale
 * @returns {(key: WordKey, values?: Record<string, string | number>) => string}
 */
export function sayer(locale) {
	const words = WORDS[locale];
	return (key, values = {}) =>
		words[key].replace(/\{(\w+)\}/g, (whole, name) =>
			name in values ? String(values[name]) : whole
		);
}

/**
 * `hana help` in one language: the intro, the commands in two columns (the
 * syntax padded by its width in columns, a long one on a line of its own) and
 * the note.
 *
 * @param {CliLocale} locale
 * @param {number} columns
 */
export function usageText(locale, columns) {
	const say = sayer(locale);
	const rows = COMMANDS[locale];
	const syntaxWidth = Math.min(
		38,
		Math.max(...rows.map(([syntax]) => displayWidth(syntax)).filter((width) => width <= 38))
	);
	const descriptionWidth = Math.max(20, columns - syntaxWidth - 4);
	/** @type {string[]} */
	const lines = [say('usageIntro'), ''];
	for (const [syntax, description] of rows) {
		const described = wrap(description, descriptionWidth);
		if (displayWidth(syntax) > syntaxWidth) {
			// A syntax wider than its column has lines of its own, wrapped to the terminal.
			wrap(syntax, columns - 4).forEach((line, index) =>
				lines.push(`${index === 0 ? '  ' : '    '}${line}`)
			);
			for (const line of described) lines.push(`  ${' '.repeat(syntaxWidth)}  ${line}`);
			continue;
		}
		described.forEach((line, index) =>
			lines.push(
				`  ${index === 0 ? padEnd(syntax, syntaxWidth) : ' '.repeat(syntaxWidth)}  ${line}`
			)
		);
	}
	lines.push('', say('usageNote'));
	return lines.join('\n');
}

/** Every language's words and commands, for the test that holds them to one another. */
export const ALL_WORDS = WORDS;
export const ALL_COMMANDS = COMMANDS;
