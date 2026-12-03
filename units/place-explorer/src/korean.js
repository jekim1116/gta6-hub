// Korean labels and search text for place records (backlog 1-1). Pure module: no DOM.
// Translation/transliteration of labels only; never adds facts (ADR-003). The English original
// is always shown by the caller; koName() returns '' when no sensible Korean reading exists.
// Rules: proper nouns, brands and titles are transliterated (외래어 표기); clear generic nouns
// are translated; anything not in the dictionaries stays English.
import {kinds,groups} from './catalog.js';

// ---- dictionaries -------------------------------------------------------------------------
// Format: "english=한국어" separated by ';' or newlines. Value '' = drop (articles),
// '@' = keep the English as is (acronyms Korean also writes in Latin letters).
const parse=s=>{const m=new Map();for(const e of s.split(/[;\n]/)){const i=e.indexOf('=');if(i<1)continue;m.set(e.slice(0,i).trim(),e.slice(i+1).trim())}return m};

const AREA=parse(`vice city=바이스 시티;vice beach=바이스 비치;port gellhorn=포트 겔혼;key lento=키 렌토;hamlet=햄릿;ambrosia=앰브로시아;capri=카프리;watson bay=왓슨 베이;waning sands=웨이닝 샌즈;gloriana key=글로리아나 키
leonida=레오니다;leonida keys=레오니다 키스;mount kalaga=마운트 칼라가;kalaga=칼라가;grassrivers=그래스리버스;mariana county=마리아나 카운티;mariana=마리아나;lummox county=러먹스 카운티;lummox=러먹스;kelly county=켈리 카운티;kelly=켈리;leonard county=레너드 카운티;leonard=레너드;vice-dale county=바이스데일 카운티`);

const TYPE=parse(`yellow loot box=노란 전리품 상자;random event=랜덤 이벤트;standout vehicle=특별 차량;bus stop=버스 정류장;under the bridge=다리 아래;hidden package=숨겨진 패키지;atm=ATM 현금인출기
street food=길거리 음식;bar=바 술집;stunt jump=스턴트 점프;safe=금고;meteorite=운석;scoop container=스쿱 컨테이너;magazine=잡지;weapon pickup=무기 픽업;café and takeout=카페 테이크아웃;cafe takeout=카페 테이크아웃
basketball hoop=농구 골대;unique weapon=유니크 무기;towable atm=견인 가능 ATM;ev charger=전기차 충전기;ahol street art=아홀 스트리트 아트;clothes shop=옷 가게;convenience store=편의점
waink curiosity=WAiNK 진귀한 물건;easter egg=이스터 에그;gas station=주유소;race=레이스;landmark=랜드마크;treasure=보물;helipad=헬리패드;drone race=드론 레이스;gang operation=갱 사업장
legends of ratface card=레전드 오브 랫페이스 카드;knife flight=나이프 플라이트;food and drink=음식 음료;nine1nine card=나인원나인 카드;delights card=딜라이츠 카드;jack of hearts card=잭 오브 하츠 카드
fishing spot=낚시 장소;ed comics card=에드 코믹스 카드;luxury watch=고급 시계;smash 'n' grab=스매시 앤 그랩;right wing card=라이트 윙 카드;los santos corkers card=로스 산토스 코커스 카드
vice city club de futbol card=바이스 시티 클럽 데 풋볼 카드;cocaine flamingo=코카인 플라밍고;waink landmark=WAiNK 랜드마크;americas next top hooker card=아메리카스 넥스트 톱 후커 카드;station=역;arcade=아케이드
liberty city penetrators card=리버티 시티 페네트레이터스 카드;vice city flamingos card=바이스 시티 플라밍고스 카드;vice city narcos card=바이스 시티 나르코스 카드;vice city manatees card=바이스 시티 매너티스 카드
liberty city wrath card=리버티 시티 래스 카드;los santos panic card=로스 산토스 패닉 카드;liberty city swingers card=리버티 시티 스윙어스 카드;backyard wrestling card=백야드 레슬링 카드;base jump=베이스 점프
los santos pounders card=로스 산토스 파운더스 카드;ammu-nation=아뮤네이션 총포상;waink sculpture=WAiNK 조각상;bank=은행;kitty litter lab=키티 리터 실험실;garage=차고;pay 'n' spray=페이 앤 스프레이
vehicle request=차량 요청;hair salon=미용실;police station=경찰서;electronics=전자제품 가게;marina=마리나;fire station=소방서;shoe shop=신발 가게;collectible card=수집 카드;pool=당구 포켓볼
hunting=사냥;shooting range=사격장;wyman car=와이먼 차량;mod shop=차량 개조소;liquor store=주류 판매점;fence=장물상;tattoo parlour=타투숍;parachuting=낙하산 강하;city / town=도시 마을
meditation spot=명상 장소;airport=공항;vehicle spawn=차량 스폰;gym=헬스장;hospital=병원;book swap=책 교환;payday loan=급전 대출;unique playlist=유니크 플레이리스트;comics=만화책;comic=만화책
style magazine=스타일 잡지;safehouse=은신처;car wash=세차장;message in a bottle=병 속 메시지;nightclub=나이트클럽;1010 mural=1010 벽화;vehicle rental=차량 대여;gang compound=갱 본거지
golf=골프;mini golf=미니 골프;ferry=페리;car meet=자동차 모임;waink noflusher=WAiNK 노플러셔;cinema=영화관`);

// Whole names (lowercase) whose word-by-word reading would be wrong or awkward.
const NAME=parse(`jason's house=제이슨의 집;towable atm=견인 가능 ATM;electric vehicle charger=전기차 충전기;ev charger=전기차 충전기;street food vendor=길거리 음식 노점;van stuck in the mud=진흙에 빠진 밴
truck stuck in the mud=진흙에 빠진 트럭;bear attack=곰 공격;plane crash=비행기 추락;car crash=자동차 사고;car accident=자동차 사고;bank robbery=은행 강도;police raid=경찰 급습;police chase=경찰 추격
drug deal=마약 거래;ghost woman=유령 여자;ghost girl=유령 소녀;missing wife=실종된 아내;bear encounter=곰 조우;alien encounter=외계인 조우;ufo encounter=UFO 조우;ghost encounter=유령 조우
swamp monster=늪 괴물;swamp witch=늪 마녀;witch of the swamp=늪의 마녀;bigfoot=빅풋;tree man=나무 인간;fortune teller=점쟁이;palm reader=손금 보는 사람;kidnapping=납치;mugging=노상강도;assassination=암살
gang robbery=갱 강도;van robbery=밴 강도;van crash=밴 충돌;burning car=불타는 자동차;car thieves=자동차 도둑들;cargo thieves=화물 도둑들;corrupt lawyer=부패한 변호사;corrupt police officer=부패한 경찰관
dirty cops=더티 캅스;crooked cops=부패 경찰;handcuffed cop=수갑 찬 경찰;kidnapped cop=납치된 경찰;naked yoga=누드 요가;nude camp=누드 캠프;runaway cow=도망친 소;save the cow=소 구하기;save the bear protest=곰 구하기 시위
missing person poster=실종자 포스터;police search=경찰 수색;police brutality=경찰 폭력;sobriety test=음주 측정;insurance fraud=보험 사기;woman arrested=체포된 여자;drunk tractor driver=술 취한 트랙터 운전자
stranded race driver=고립된 레이스 드라이버;snake attack=뱀 공격;snake in the trunk=트렁크 속 뱀;bear in a dumpster=대형 쓰레기통 속 곰;man vs bear=남자 vs 곰;caveman vs panther=원시인 vs 표범;rottweiler vs iguana=로트와일러 vs 이구아나
dumpster diver=쓰레기통 뒤지는 사람;dumpster man=쓰레기통 남자;dumpster lawyer=덤프스터 로이어;yard sale=차고 세일;garage band=차고 밴드;escaped prisoners=탈옥수들;wounded hunter=부상당한 사냥꾼;helping hunters=사냥꾼 돕기
man in a fox costume=여우 옷을 입은 남자;man in the sewer=하수도 속 남자;voice in the sewer=하수도 속 목소리;strange voice in the sewer=하수도 속 이상한 목소리;man with vr glasses=VR 안경을 쓴 남자
lady with a couch=소파를 든 여성;lady with a broken car=고장 난 차를 가진 여성;lady with car trouble=차 고장 난 여성;drunk man and police=술 취한 남자와 경찰;drunk woman arrested=체포된 술 취한 여자
cop tied to a chair=의자에 묶인 경찰;man tied up in a barn=헛간에 묶인 남자;bear protesters=곰 시위대;polar bear activists=북극곰 활동가들;polar bear protest=북극곰 시위;animal rights protest=동물권 시위
animal services protest=동물 보호소 시위;bear truck protest=곰 트럭 시위;drug boat crash=마약 보트 사고;gang car crash=갱 자동차 사고;delivery van crash=배달 밴 사고;sahara van crash=사하라 밴 사고;sahara truck crash=사하라 트럭 사고
car broke down=고장 난 자동차;atm theft=ATM 절도;atm scam=ATM 사기;police car theft=경찰차 절도;junkie car theft=중독자의 자동차 절도;homeless woman car theft=노숙 여성의 자동차 절도;anti-theft car=도난 방지 차
burning car collision=불타는 자동차 충돌;roadside forest fire=길가 산불;field fire=들불;abandoned vehicle fire=버려진 차량 화재;lab explosion=실험실 폭발;smuggler boat explosion=밀수 보트 폭발;exploding smuggler boat=폭발하는 밀수 보트
gas station robbery=주유소 강도;gas station struggle=주유소 몸싸움;gas station drug stop=주유소 마약 단속;jewelry store heist=보석 가게 털이;store robbery=상점 강도;store hold-up=상점 강도;store hostage rescue=상점 인질 구출
warehouse hostage=창고 인질;armored truck robbery=장갑 트럭 강도;armored truck attack=장갑 트럭 습격;banana robbery=바나나 강도;banana robber=바나나 강도;bikini robbery=비키니 강도;wheelchair robbery=휠체어 강도
old lady robber=노부인 강도;scooter robber=스쿠터 강도;mobility scooter robber=전동 스쿠터 강도;drugged robber=약에 취한 강도;botched robbery=실패한 강도;quick mug=날치기;tow truck scuffle=견인차 몸싸움
car fight=자동차 싸움;two men fight=두 남자의 싸움;caravan fight=캐러밴 싸움;gang revenge=갱 복수;gang trade=갱 거래;gang music video=갱 뮤직비디오;gang member assaulted=폭행당한 갱 조직원;biker gang execution=바이커 갱 처형
police drug bust=경찰 마약 단속;kitty drug bust=키티 마약 단속;stash bust=은닉처 단속;drug stop arrest=마약 단속 체포;taser arrest=테이저 체포;dui stop=음주운전 단속;drunk driver pulled over=단속에 걸린 음주운전자
police raid=경찰 급습;riot squad raid=진압대 급습;criminal transport=범죄자 호송;package delivery=택배 배달;tractor request=트랙터 요청;weapon demo=무기 시연;loot exchange=전리품 교환;getaway fail=도주 실패
haunted bridge=귀신 들린 다리;ghost road=유령 도로;ghost ship=유령선;bridge jumpers=다리에서 뛰어내리는 사람들;people jumping in the water=물에 뛰어드는 사람들;living statue=살아 있는 조각상;street percussionist=거리 타악기 연주자
golden street performer=황금 거리 공연자;street race challenge=스트리트 레이스 챌린지;alien witness=외계인 목격자;alien spotting=외계인 목격;alien fan=외계인 팬;alien aficionado=외계인 애호가;alien conspiracy ranter=외계인 음모론자
skunk ape sighting=스컹크 에이프 목격;bigfoot scare=빅풋 소동;merman encounter=인어 남자 조우;mines encounter=광산 조우;festive poodle=축제 푸들;thieving dog=도둑 개;caged sphynx cat=우리에 갇힌 스핑크스 고양이
loose pet tiger=탈출한 애완 호랑이;stolen tiger in van=밴 속 도난 호랑이;tigers in the garages=차고 속 호랑이들;cool dog on a jet ski=제트스키 탄 멋진 개;dog on a jetski=제트스키 탄 개;boar rams a man=남자를 들이받는 멧돼지
iguana target practice=이구아나 사격 연습;target practice=사격 연습;target practice with rednecks=레드넥들과 사격 연습;pest shooting contest=해충 사격 대회;shooting contest=사격 대회;redneck shooting party=레드넥 사격 파티
sleeping cashier=잠든 계산원;cashier with asthma=천식 걸린 계산원;exercise bike=운동용 자전거;cyclist road rage=자전거 운전자의 난폭 운전;drive-by shooting=드라이브 바이 총격;police bust=경찰 단속
vr gamer=VR 게이머;meth head=필로폰 중독자;meth head woman=필로폰 중독 여성;drunken sailor=술 취한 선원;vagrant informant=부랑자 정보원;vagrant hijacker=부랑자 납치범;disgruntled employee=불만 많은 직원
former ceo=전직 CEO;delirious farmer=정신 착란 농부;primal man=원시인 남자;targeted man=표적이 된 남자;peeping tom=훔쳐보는 사람;matching tattoos=커플 타투;toilet talk=화장실 대화;cannon smokers=대마 흡연자들
farm wife asking for help=도움을 청하는 농부 아내;homeless woman asks for money=돈을 구걸하는 노숙 여성;old man asks for a cigarette=담배를 청하는 노인;drunkard asking for money=돈을 구걸하는 술꾼
rich man attacked by a bear=곰에게 습격당한 부자;tourist attacked by a bear=곰에게 습격당한 관광객;hunter shoots his friend=친구를 쏜 사냥꾼;two girls a ride home=두 소녀 집까지 태워 주기
being hunted=사냥당하는 중;woman in cuffs=수갑 찬 여자;angry man on his car=차 위의 화난 남자;drunk man on a police car=경찰차 위의 술 취한 남자;drunk guy on police car=경찰차 위의 술 취한 남자
naked man fleeing the police=경찰을 피해 달아나는 벌거벗은 남자;robbed naked man=강도당한 벌거벗은 남자;robbed at the atm=ATM에서 강도당함;man stuck on a dirt road=비포장도로에 갇힌 남자
deal gone wrong=틀어진 거래;sofa help=소파 도움;couch trap=소파 함정;cigarette trick=담배 트릭;gasoline bath=휘발유 목욕;half brick of cocaine=코카인 반 덩어리;brick of cocaine=코카인 덩어리
meteorite fragment=운석 조각;meteorite fragments=운석 조각들;scuba gear=스쿠버 장비;sticky bombs=점착 폭탄;molotov cocktails=화염병;rocket launcher=로켓 발사기;sniper rifle=저격소총;produce stall=농산물 가판대
boiled peanuts stand=삶은 땅콩 가판대;collectible card=수집 카드;police station=경찰서;juice stall=주스 가판대;refreshments stand=음료 가판대;refreshments stall=음료 가판대;wine stall=와인 가판대;coffee stall=커피 가판대
orange juice stall=오렌지 주스 가판대;wrench=렌치;dolphin mailbox=돌고래 우편함;parachute=낙하산;luxury watch=고급 시계;skunk ape effigy=스컹크 에이프 모형;gang compound=갱 본거지;liquor store=주류 판매점
car meet=자동차 모임;cafe=카페;bar=바;safe=금고;atm=ATM;kiosk=키오스크;shipwreck=난파선;legendary deer=전설의 사슴;fishing shacks=낚시 오두막;small weed farm=소규모 대마 농장;the hunt=사냥`);

// Multi-word phrases matched before single tokens (case-insensitive, whole words).
const PHRASE=parse(`yellow loot boxes=노란 전리품 상자들;yellow loot box=노란 전리품 상자;black loot box=검은 전리품 상자;loot box=전리품 상자;loot boxes=전리품 상자들
under the bridge=다리 아래;message in a bottle=병 속 메시지;stunt jump=스턴트 점프;stunst jump=스턴트 점프;base jump=베이스 점프;knife flight=나이프 플라이트;easter egg=이스터 에그
vice city=바이스 시티;liberty city=리버티 시티;los santos=로스 산토스;san andreas=산 안드레아스;san fierro=샌 피에로;vice beach=바이스 비치;port gellhorn=포트 겔혼;key lento=키 렌토;watson bay=왓슨 베이;waning sands=웨이닝 샌즈;gloriana key=글로리아나 키
ocean beach=오션 비치;washington beach=워싱턴 비치;peacock bay=피콕 베이;little cuba=리틀 쿠바;la perle=라 펄;decor district=데코 디스트릭트;mount kalaga=마운트 칼라가;lake leonida=레이크 레오니다;leonida keys=레오니다 키스
legends of ratface=레전드 오브 랫페이스;jack of hearts=잭 오브 하츠;right wing: america's hero=라이트 윙: 아메리카스 히어로;america's next top hooker=아메리카스 넥스트 톱 후커;ed comics universe=에드 코믹스 유니버스
club de fútbol=클럽 데 풋볼;club de futbol=클럽 데 풋볼;backyard wrestling=백야드 레슬링;nuestra señora=누에스트라 세뇨라;bang for your buck=뱅 포 유어 벅;ashes of glory=애시스 오브 글로리;sands of time=샌즈 오브 타임
bank of liberty=뱅크 오브 리버티;city of vice=시티 오브 바이스;street trash=스트리트 트래시;street art=스트리트 아트;street food=길거리 음식;top fun drones=톱 펀 드론스;animal crackers=애니멀 크래커스
pay 'n' spray=페이 앤 스프레이;smash 'n' grab=스매시 앤 그랩;hit 'n' run=히트 앤 런;stop'n'snack=스톱앤스낵;stop 'n' snack=스톱앤스낵;ammu-nation=아뮤네이션;purple drank=퍼플 드랭크
gas station=주유소;police station=경찰서;police department=경찰서;fire station=소방서;fire rescue station=소방 구조대;fire rescue dept=소방서;coast guard base=해안경비대 기지;jason's house=제이슨의 집;cell phone=휴대폰;fire rescue=소방 구조대;fire dept=소방서;train station=기차역;metro station=메트로역;metromover station=메트로무버역
charging station=충전소;air station=항공 기지;coast guard=해안경비대;medical center=메디컬 센터;medical offices=의원;health clinic=클리닉;national park=국립공원;country club=컨트리클럽;golf club=골프 클럽;rv park=RV 파크
electric vehicle charger=전기차 충전기;ev charger=전기차 충전기;car wash=세차장;car meet=자동차 모임;convenience store=편의점;liquor store=주류 판매점;food mart=푸드 마트;mini mart=미니 마트;super market=슈퍼마켓
barber shop=이발소;pawn shop=전당포;gun shop=총포상;hair salon=미용실;tattoo parlour=타투숍;payday loans=페이데이 론;flea market=벼룩시장;street food vendor=길거리 음식 노점;soul food=솔 푸드
skunk ape=스컹크 에이프;meteorite fragment=운석 조각;meteorite fragments=운석 조각들;hunting spot=사냥터;weed grow=대마 재배지;weed farm=대마 농장;stash house=은닉처;trap house=마약 소굴;gold mine=금광
water wheel=물레방아;water treatment plant=정수 처리장;sewage treatment plant=하수 처리장;treatment plant=처리장;power plant=발전소;paper mill=제지 공장;parking lot=주차장;parking garage=주차 건물;construction site=공사 현장
dive site=다이빙 포인트;phone box=전화 부스;sniper rifle=저격소총;assault rifle=돌격소총;rocket launcher=로켓 발사기;grenade launcher=유탄 발사기;sticky bombs=점착 폭탄;molotov cocktails=화염병;frag grenades=파편 수류탄
scuba gear=스쿠버 장비;target practice=사격 연습;shooting range=사격장;jet ski=제트스키;yard sale=차고 세일;luxury watch=고급 시계;styling magazine=스타일링 잡지;book swap=책 교환;collectible card=수집 카드
tiger grouper=타이거 그루퍼;black grouper=블랙 그루퍼;largemouth bass=큰입우럭;channel catfish=찬넬동자개;sea rock bass=시 록 배스;black drum=블랙 드럼;stoplight parrotfish=스톱라이트 파랑비늘돔
ferris wheel=대관람차;grow room=재배실;drug ring=마약 조직;kitty litter=키티 리터;opponent pool=당구 상대;vehicle impound lot=차량 견인 보관소;international airport=국제공항;seven mile bridge=세븐 마일 브리지;mile zero=마일 제로;quarter mile=쿼터 마일
the cowboy's prayer=카우보이의 기도;sea sparrow=시 스패로;burger shot=버거 샷;pollo diablo=폴로 디아블로;deep red=딥 레드;dusty pink=더스티 핑크;light blue=라이트 블루;make-up=메이크업;b&g=B&G
dicked down in deep space=딕트 다운 인 딥 스페이스;off the hook=오프 더 후크;trigger happy=트리거 해피;body copy=보디 카피;drive shaft=드라이브 샤프트;manly gaze=맨리 게이즈;son of a gun=선 오브 어 건`);

// Case-sensitive overrides: Capitalized = part of a proper name (transliterate),
// lowercase = descriptive word (translate).
const CASED=parse(`Beach=비치;beach=해변;Island=섬;island=섬;North=노스;north=북쪽;South=사우스;south=남쪽;East=이스트;east=동쪽;West=웨스트;west=서쪽;Central=센트럴;central=중앙
Lake=레이크;lake=호수;River=강;river=강;Mount=마운트;Road=로드;road=도로;Sea=시;sea=바다;Mud=머드;mud=진흙;Knife=나이프;knife=칼;Base=베이스;base=기지;Old=올드;old=오래된
Water=워터;water=물;Hole=홀;hole=구멍;Light=라이트;light=조명;House=하우스;house=집;Trash=트래시;trash=쓰레기;Field=필드;field=들판;Front=프런트;Sky=스카이;sky=하늘
Gold=골드;gold=금;Silver=실버;silver=은;Bronze=브론즈;Red=레드;red=빨간;Blue=블루;blue=파란;Green=그린;green=초록;Black=블랙;black=검은;White=화이트;white=흰;Pink=핑크;Purple=퍼플;Yellow=옐로;yellow=노란
Orange=오렌지;Big=빅;big=큰;Little=리틀;little=작은;Grand=그랜드;Great=그레이트;Golden=골든;Royal=로열;Wild=와일드;Free=프리;High=하이;Hot=핫;Super=슈퍼;Happy=해피;Lucky=러키;Deep=딥;Full=풀
A=@;I=@;St.=세인트;st.=세인트;Dr.=닥터;Co.=컴퍼니;Inc.=@;Jr.=주니어;Sr.=시니어`);

// Single words, matched lowercase.
const WORD=parse(`
the=;card=카드;cards=카드;box=상자;boxes=상자;loot=전리품;atm=@;city=시티;bridge=다리;vice=바이스;county=카운티;street=스트리트;jump=점프;stunt=스턴트;safe=금고;ave=애비뉴;avenue=애비뉴;meteorite=운석
scoop=스쿱;bar=바;cocaine=코카인;fragment=조각;fragments=조각;container=컨테이너;containers=컨테이너;hoop=골대;towable=견인 가능;station=역;art=아트;electric=일렉트릭;los=로스;flamingo=플라밍고;flamingos=플라밍고스
vehicle=차량;vehicles=차량;santos=산토스;charger=충전기;food=음식;liberty=리버티;ahol=아홀;top=톱;nine=나인;ocean=오션;vice-dale=바이스데일;gas=가스;de=데;america's=아메리카스;americas=아메리카스;america=아메리카;club=클럽;car=자동차;cars=자동차
standard=스탠더드;vendor=노점;gellhorn=겔혼;helipad=헬리패드;key=키;keys=키스;la=라;st=스트리트;right=라이트;wing=윙;garage=차고;garages=차고;ratface=랫페이스;nw=@;ne=@;sw=@;se=@;fun=펀;legends=레전드;legend=레전드;drones=드론스;drone=드론
blvd=블러바드;boulevard=블러바드;jack=잭;delights=딜라이츠;xero=제로;downtown=다운타운;kelly=켈리;weed=대마;stash=은닉처;flight=플라이트;vapid=베이피드;hearts=하츠;comics=코믹스;comic=코믹;magazine=잡지;magazines=잡지;overpass=고가도로
ed=에드;universe=유니버스;hotel=호텔;hotels=호텔;police=경찰;hotspot=핫스폿;hero=히어로;store=상점;declasse=데클라세;corkers=코커스;luxury=고급;railroad=철도;bay=베이;tequesta=테케스타;tesqueta=테케스타;raceway=레이스웨이
pegassi=페가시;mariana=마리아나;fútbol=풋볼;futbol=풋볼;watch=시계;rooftop=옥상;penetrators=페네트레이터스;next=넥스트;roof=지붕;leonida=레오니다;leonidan=레오니다;kalaga=칼라가;catalan=카탈란;dr=드라이브;lab=실험실;maibatsu=마이바츠
narcos=나르코스;hooker=후커;cafe=카페;café=카페;manatees=매너티스;manatee=매너티;panic=패닉;book=책;books=책;bravado=브라바도;wrath=래스;tower=타워;towers=타워;lento=렌토;sands=샌즈;capri=카프리;backyard=백야드
ambrosia=앰브로시아;port=포트;hamlet=햄릿;wrestling=레슬링;man=남자;men=남자들;swingers=스윙어스;crate=상자;mart=마트;waning=웨이닝;leonard=레너드;pounders=파운더스;fire=화재;atlantic=애틀랜틱;easter=이스터;egg=에그
thrillbilly=스릴빌리;pawn=전당포;belville=벨빌;rifle=소총;pool=풀;kitty=키티;robbery=강도;litter=리터;park=공원;boat=보트;boats=보트;nuestra=누에스트라;señora=세뇨라;cswy=코즈웨이;causeway=코즈웨이;parking=주차장
tattoo=타투;tattoos=타투;center=센터;warehouse=창고;rialto=리알토;request=요청;marina=마리나;washington=워싱턴;gun=총;guns=총기;salton=솔턴;pay=페이;spray=스프레이;cash=캐시;del=델;styling=스타일링;perle=펄;buck=벅
crash=사고;sniper=저격;animal=동물;animals=동물;run=런;canal=운하;van=밴;lummox=러먹스;peacock=피콕;ron=론;swamp=늪;thompson=톰슨;san=샌;poolside=풀사이드;bear=곰;bang=뱅;bobcat=밥캣;construction=공사;underwater=수중
train=기차;vcia=@;albany=올버니;coffee=커피;dezombifier=디좀비파이어;rd=로드;woman=여자;women=여자들;dumpster=대형 쓰레기통;wheel=바퀴;southside=사우스사이드;shop=가게;market=마켓;balsero=발세로;phone=전화
truck=트럭;rio=리오;office=사무실;range=사격장;buckingham=버킹엄;skunk=스컹크;tag=태그;part=부품;king=킹;crosstown=크로스타운;watson=왓슨;sports=스포츠;stand=가판대;code=코드;urca=우르카;ape=에이프;bayside=베이사이드
apartments=아파트;apartment=아파트;fleeca=플리카;golf=골프;crystal=크리스털;trailer=트레일러;loop=루프;facility=시설;site=현장;laird=레어드;drug=마약;drugs=마약;building=건물;shack=오두막;shacks=오두막;millport=밀포트;hunting=사냥
cuba=쿠바;spot=장소;stall=가판대;western=웨스턴;benefactor=베네팩터;pfister=피스터;parachute=낙하산;drunk=술 취한;qr=@;lawyer=변호사;manhole=맨홀;department=부서;rescue=구조;liquor=주류;liquors=주류;alpha=알파
rockridge=록리지;room=방;decor=데코;district=디스트릭트;sound=사운드;auto=오토;farm=농장;farms=농장;randy=랜디;scuba=스쿠버;gear=장비;alien=외계인;aliens=외계인;driveshaft=드라이브샤프트;nagasaki=나가사키;tempesta=템페스타
billboard=광고판;noflushers=노플러셔스;noflusher=노플러셔;helicopter=헬리콥터;effigy=모형;caddy=캐디;meditation=명상;gang=갱;airfield=비행장;draper=드레이퍼;dock=부두;docks=부두;dalton=달턴;drive=드라이브;jewelry=보석;jewellery=보석
emerald=에메랄드;condominiums=콘도미니엄;trial=트라이얼;vc=@;youga=유가;gauntlet=건틀릿;ghost=유령;belpoint=벨포인트;sticky=점착;bombs=폭탄;bomb=폭탄;chair=의자;ark=아크;fridge=냉장고;navy=해군;buckskin=벅스킨
gym=체육관;outdoor=야외;lockup=창고;grayson=그레이슨;chihuahua=치와와;hotdogs=핫도그;westbrook=웨스트브룩;camp=캠프;crackers=크래커스;cops=경찰;cop=경찰;dominator=도미네이터;drank=드랭크;coquette=코켓;saputka=사풋카
cargo=화물;encounter=조우;bags=가방;bag=가방;kit=키트;mattress=매트리스;grassrivers=그래스리버스;shorefront=쇼어프런트;bank=은행;point=포인트;trap=함정;restaurant=레스토랑;harbor=하버;harbour=하버;oil=오일
flea=벼룩;juice=주스;home=홈;noche=노체;abandoned=버려진;griffin=그리핀;dinka=딩카;boomazoom=붐어줌;moreau=모로;goliath=골리앗;quarry=채석장;moses=모지스;vitello=비텔로;molotov=몰로토프;cocktails=칵테일;attack=공격
santa=산타;sierra=시에라;small=작은;dog=개;dogs=개;sunken=가라앉은;launcher=발사기;sparrow=스패로;rocket=로켓;crowex=크로웩스;grotti=그로티;strait=해협;salon=살롱;motel=모텔;international=국제;stockyard=스톡야드;ptt=@
whale=고래;shot=샷;wash=워시;lombank=롬뱅크;ashore=어쇼어;court=코트;opportunity=기회;gator=게이터;ltd=@;springs=스프링스;produce=농산물;shooting=사격;shotgun=산탄총;lockbox=보관함;canyon=캐니언;swap=교환;royale=로열
gloriana=글로리아나;tiger=호랑이;channel=채널;challenge=챌린지;opponent=상대;rodgers=로저스;ranch=랜치;zombie=좀비;annis=아니스;invetero=인베테로;seashark=시샤크;treatment=처리;cinco=신코;torres=토레스;lujuriosa=루후리오사
ship=배;swallow=스왈로;glory=글로리;side=사이드;president=대통령;target=표적;practice=연습;pallet=팔레트;pills=알약;dusty=더스티;dive=다이빙;gt=@;table=테이블;maroon=머룬;condo=콘도;condos=콘도;sahara=사하라;airport=공항
rusty=러스티;residences=레지던스;youngin=영인;metro=메트로;uncle=엉클;hospital=병원;metromover=메트로무버;shipwreck=난파선;richardson=리처드슨;jackson=잭슨;brothers=브라더스;slinger=슬링어;pollo=폴로;diablo=디아블로;taco=타코
podium=포디엄;captain=캡틴;associates=어소시에이츠;meth=필로폰;guardia=과르디아;legendary=전설의;hog=호그;tides=타이즈;vineyard=바인야드;cuban=쿠바;milk=밀크;globe=글로브;tisha-wocka=티샤워카;basic=베이식;refreshments=음료
party=파티;mile=마일;nut=너트;message=메시지;bottle=병;collectible=수집용;spa=스파;cone=콘;clarissa=클라리사;macalister=매캘리스터;waste=폐기물;services=서비스;criminals=범죄자;grow=재배;mural=벽화;radio=라디오;canis=캐니스
marshall=마셜;karin=카린;airgator=에어게이터;airboat=에어보트;comet=코멧;lapwing=랩윙;broken=부서진;lock=잠금;global=글로벌;tybee=타이비;banshee=밴시;lucia=루시아;ética=에티카;laxa=락사;vs=vs;yacht=요트;angel=엔젤
hunter=사냥꾼;hunters=사냥꾼들;shrooms=버섯;bat=배트;acid=애시드;toilet=화장실;jet=제트;nipper=니퍼;theft=절도;emperor=엠퍼러;tires=타이어;tyre=타이어;dubsta=덥스타;couch=소파;rsx=@;riata=리아타;mailbox=우편함;wooden=나무
mamba=맘바;reynolds=레이놀즈;doubloon=더블룬;lighthouse=등대;deli=델리;game=게임;arrow=애로;el=엘;vault=볼트;convenience=편의;souvenirs=기념품;marbles=마블스;burger=버거;burgers=버거;nola=놀라;ferruccio=페루치오;tucci=투치
callus=캘러스;whs=@;hair=헤어;rv=@;brooks=브룩스;storage=창고;carter=카터;dirt=비포장;southwind=사우스윈드;waxman=왁스먼;blanc=블랑;blood=블러드;sapphire=사파이어;acai=아사이;dreams=드림스;cherry=체리;mezzasega=메자세가
espresso=에스프레소;delgado=델가도;country=컨트리;general=제너럴;hut=헛;ice=아이스;plane=비행기;pistol=권총;pistols=권총;treasure=보물;northbrook=노스브룩;queen=퀸;mine=광산;mines=광산;tallaloko=탈랄로코;apple=애플
transfer=환적;power=파워;candy=캔디;final=파이널;chapter=챕터;hook=후크;foiled=포일드;pêche=페슈;ccw=@;caracara=카라카라;bobber=보버;windsor=윈저;toros=토로스;progen=프로젠;emerus=에메루스;dundreary=던드레리;chino=치노
imponte=임폰테;akane=아카네;pond=연못;southwest=사우스웨스트;highway=고속도로;southeast=사우스이스트;northwest=노스웨스트;northeast=노스이스트;victor=빅터;maravilla=마라비야;money=돈;hobo=호보;marcus=마커스;cowboy=카우보이
prayer=기도;drake=드레이크;kingfishers=킹피셔스;kingfisher=킹피셔;vr=@;bedroom=침실;sanchez=산체스;sovereign=소버린;protest=시위;protesters=시위대;ski=스키;cigarette=담배;cigar=시가;hall=홀;driver=운전자;duke=듀크;fox=여우
influencer=인플루언서;mallard=맬러드;race=레이스;elegy=엘레지;burning=불타는;kolt=콜트;kolts=콜츠;attacked=습격당한;lady=여성;corrupt=부패한;buckets=버킷츠;robber=강도;robbers=강도;coast=코스트;guard=경비;teal=틸;übermacht=위버마흐트
transgressor=트랜스그레서;dolphin=돌고래;ancient=고대;ceremonial=의식용;sewage=하수;jason=제이슨;anchor=앵커;mall=몰;air=에어;seven=세븐;wonder=원더;shoreline=쇼어라인;mini=미니;peewees=피위스;mermaid=머메이드;supply=서플라이
supplies=용품;endzone=엔드존;style=스타일;coastal=코스털;tech=테크;fishing=낚시;sunrise=선라이즈;kingpin=킹핀;import=수입;wine=와인;wines=와인;quick=퀵;loans=론;loan=론;payday=페이데이;sand=샌드;florence=플로렌스;sugar=슈거
fitz-gerald=피츠제럴드;grill=그릴;tiki=티키;lot=부지;banana=바나나;balcony=발코니;rico=리코;huxley=헉슬리;plate=플레이트;majestic=머제스틱;thirsty=서스티;soul=솔;adventure=어드벤처;bakery=베이커리;mamma=맘마;alderney=올더니
creek=크리크;gasoline=휘발유;boiled=삶은;peanuts=땅콩;wokester=워크스터;giant=자이언트;left=레프트;arts=아츠;bluegrass=블루그래스;admiral=애드미럴;shore=쇼어;hwy=하이웨이;cicada=시케이다;manifest=매니페스트;medical=메디컬;stars=스타스;mill=밀
shaft=샤프트;body=보디;bombazo=봄바소;rollerz=롤러즈;isla=이슬라;speedway=스피드웨이;locked=잠긴;vamos=바모스;perro=페로;slamvan=슬램밴;brute=브루트;boxville=박스빌;stallion=스탤리언;avarus=아바루스;sirius=시리우스;walton=월턴
phoenix=피닉스;picador=피카도르;yosemite=요세미티;manana=마냐나;mañana=마냐나;route=루트;roadside=길가;barebone=베어본;interstate=인터스테이트;mvp=@;stadium=경기장;hellfire=헬파이어;ride=라이드;penumbra=페넘브라;love=러브
ufo=UFO;missing=실종;reward=보상;gamer=게이머;baseball=야구;fortune=포춘;vf=@;smg=@;unique=유니크;space=스페이스;trick=트릭;girl=소녀;girls=소녀들;floating=떠 있는;bust=단속;death=데스;bombora=봄보라;principe=프린시페
maverick=매버릭;passion=패션;vatra=바트라;ambassador=앰배서더;naked=벌거벗은;tv=TV;badge=배지;lowrider=로라이더;wallet=지갑;sewer=하수도;wrench=렌치;seaplane=수상비행기;dodo=도도;dragon=드래곤;thieves=도둑들;thief=도둑
shed=헛간;cat=고양이;door=문;stairs=계단;porch=현관;view=뷰;evergreen=에버그린;customs=커스텀스;custom=커스텀;paradise=파라다이스;compound=본거지;sign=간판;allied=얼라이드;shrimp=새우;vinyl=바이닐;star=스타;private=프라이빗
goose=구스;tavern=태번;oak=오크;bell=벨;firearms=총기;eagle=이글;gifts=선물;ring=링;electronics=전자제품;bowling=볼링;boatworks=보트웍스;junkyard=고물상;studio=스튜디오;community=커뮤니티;casa=카사;exotic=이그조틱;mining=마이닝
ink=잉크;freedom=프리덤;mariposa=마리포사;tide=타이드;villette=빌레트;lounge=라운지;museum=박물관;wildland=와일드랜드;zoo=동물원;rosa=로사;romeo=로미오;wolf=울프;tent=텐트;popper=포퍼;crab=게;volcano=볼케이노;time=타임
tasty=테이스티;temaki=테마키;brew=브루;citrus=시트러스;pump=펌프;marshland=마시랜드;fruit=과일;bbq=바비큐;sombrilla=솜브리야;creamery=크리머리;snack=스낵;redneck=레드넥;rednecks=레드넥들;tree=나무;hostage=인질;drop=드롭
deck=갑판;sumerian=수메리안;antenna=안테나;mast=마스트;arcadia=아카디아;shorebeach=쇼어비치;mirimar=미리마;delphino=델피노;cir=서클;circle=서클;resort=리조트;orchard=과수원;apollo=아폴로;aggregates=골재;ivory=아이보리
bass=배스;rock=록;rocks=록스;fish=물고기;eel=장어;walker=워커;vespucci=베스푸치;mansion=저택;illegal=불법;radar=레이더;polilla=폴리야;negra=네그라;fitness=피트니스;hq=@;dino=디노;tropical=트로피컬;tour=투어;oval=오벌
figure=피겨;rush=러시;track=트랙;tracks=선로;freeway=고속도로;tunnel=터널;bmx=@;biker=바이커;bikers=바이커들;armory=무기고;shipping=해운;bison=바이슨;scorcher=스코처;manchez=만체스;volatus=볼라투스;eye=아이;flower=플라워
rancher=랜처;infernus=인퍼너스;smuggler=밀수꾼;classique=클래시크;rebel=레벨;kamacho=카마초;hustler=허슬러;zorrusso=조루소;bandito=반디토;hydroblast=하이드로블라스트;lure=루어;lookout=전망대;trail=트레일;roadworks=도로 공사
dairy=데어리;sculpture=조각상;zero=제로;mouth=마우스;graffiti=그라피티;parkway=파크웨이;drawbridge=도개교;footbridge=보도교;drain=배수로;pine=파인;pelican=펠리컨;bright=브라이트;rentals=렌털;rental=렌털;ascot=애스콧;paragon=패러건
furia=푸리아;wreck=난파선;selkie=셀키;halloween=핼러윈;carcass=사체;cabin=오두막;friends=친구들;friend=친구;statue=조각상;status=스테이터스;traffic=교통;clubs=클럽;deal=거래;squalo=스콸로;yard=야드;sale=세일;hat=모자;son=아들
boom=붐;woodland=우드랜드;paint=페인트;cow=소;person=사람;effect=이펙트;rookie=루키;tractor=트랙터;neon=네온;cheetah=치타;hvy=@;cliff=절벽;trunk=트렁크;frag=파편;grenades=수류탄;grenade=수류탄;buggy=버기;junkie=중독자
stranded=고립된;alligator=악어;capsule=캡슐;flamer=플레이머;bath=목욕;gallivanter=갤리밴터;enduro=엔듀로;bunker=벙커;former=전직;member=조직원;dirty=더티;special=스페셜;lights=라이츠;camera=카메라;caravan=캐러밴;octane=옥테인
tourist=관광객;bird=새;blazer=블레이저;jubilee=주빌리;raid=급습;fight=싸움;killer=킬러;deer=사슴;weapons=무기;weapon=무기;quantum=퀀텀;venomous=베노머스;osprey=오스프리;journey=저니;video=비디오;streamer=스트리머;utility=유틸리티
markings=표식;haunted=귀신 들린;cashier=계산원;albino=알비노;clothing=의류;arrested=체포된;sofa=소파;armored=장갑;costume=의상;floor=층;flag=깃발;cave=동굴;flyer=전단;bucket=양동이;pier=부두;rider=라이더;wife=아내
waink=@;nine1nine=나인원나인;bus=버스;taxi=택시;stop=스톱;limo=리무진;motorsport=모터스포츠;motorsports=모터스포츠;motors=모터스;automotive=오토모티브;classic=클래식;penitentiary=교도소;prison=교도소;sheriff=보안관
arena=아레나;fang=팽;inked=잉크드;mermaids=머메이드;unisex=유니섹스;beauty=뷰티;beauties=뷰티스;barber=바버;waffles=와플;waffle=와플;seafood=해산물;pizza=피자;diner=다이너;kitchen=키친;cuisine=요리;bistro=비스트로;pantry=팬트리
pub=펍;saloon=살롱;lodge=로지;inn=인;suites=스위트;villa=빌라;villas=빌라;palms=팜스;palm=팜;plaza=플라자;square=스퀘어;gardens=가든스;garden=가든;bowl=볼;gallery=갤러리;theater=극장;theatre=극장;church=교회;chapel=예배당
school=학교;college=칼리지;university=대학교;library=도서관;court=코트;courthouse=법원;terminal=터미널;ferry=페리;hangar=격납고;runway=활주로;depot=차고지;yard=야드;scrapyard=폐차장;salvage=고물;refinery=정유소;factory=공장
plant=공장;silo=사일로;crane=크레인;dish=안테나 접시;lab=실험실;research=연구;observatory=천문대;amphitheater=원형극장;cemetery=묘지;monument=기념비;fountain=분수;lookout=전망대;outcrop=노두;cairns=케언;paper=페이퍼
sign=간판;skate=스케이트;skatepark=스케이트파크;court=코트;basketball=농구;football=풋볼;soccer=축구;tennis=테니스;stadium=경기장;arena=아레나;gas=가스;fuel=연료;electronic=전자;phones=휴대폰;gadgets=가젯
works=웍스;naval=해군;ferris=페리스;financial=파이낸셜;ballet=발레;opera=오페라;piano=피아노;iron=아이언;irons=아이언스;tactical=택티컬;outlet=아울렛;state=스테이트;urban=어반;gift=선물;souvenir=기념품;sunshine=선샤인;thrift=중고
bargain=바겐;world=월드;cell=셀;best=베스트;pearl=펄;nova=노바;towing=견인;logistics=물류;carrier=캐리어;backroom=백룸;boathouse=보트하우스;three=스리;care=케어;speedshop=스피드숍;off-road=오프로드;diamonds=다이아몬드;fast=패스트
town=타운;jewelers=보석상;cross=크로스;railway=철도;mule=뮬;village=빌리지;indoor=실내;grove=그로브;rose=로즈;future=퓨처;drinks=음료;brandy=브랜디;family=패밀리;cafeteria=카페테리아;counter=카운터;vegan=비건;bread=빵
grocery=식료품;beaver=비버;roots=루츠;crust=크러스트;cup=컵;fresh=프레시;touchdown=터치다운;civic=시빅;coral=코럴;omega=오메가;palmetto=팔메토;cream=크림;lakeside=레이크사이드;logging=벌목;snapper=스내퍼;american=아메리칸
industrial=산업;goods=용품;moon=문;signed=사인된;drag=드래그;slam=슬램;long=롱;short=쇼트;intermediate=중급;blast=블래스트;landfill=매립지;saber=세이버;sunset=선셋;crawler=크롤러;hellion=헬리온;third=서드;burrito=부리토
beer=맥주;rope=로프;hell=헬;truth=트루스;ocelot=오셀롯;golfer=골퍼;boy=보이;speedy=스피디;sun=선;predator=프레데터;coconuts=코코넛;bun=번;bonanza=보난자;coal=석탄;visitor=방문자;ramp=램프;prairie=프레리;plus=플러스;gate=게이트
rally=랠리;swing=스윙;spaceship=우주선;hovercraft=호버크라프트;unidentified=미확인;dead=데드;aqua=아쿠아;badger=배저;spy=스파이;neptune=넵튠;princess=프린세스;bubblegum=버블껌;starlet=스탈렛;effluvia=이플루비아;leaf=리프
links=링크스;conch=콩크;amalfi=아말피;sundown=선다운;ajax=에이잭스;inc=@;mid=미드;type=타입;brian=브라이언;frank=프랭크;joe=조;jacob=제이컵;donnie=도니;emilio=에밀리오;tucker=터커;dexter=덱스터;sal=샐;martha=마사
mario=마리오;anthony=앤서니;julian=줄리언;christian=크리스천;jimmy=지미;bud=버드;zeke=지크;pimple=핌플;tommy=토미;vercetti=버세티;harrison=해리슨;cole=콜;tamarro=타마로;wyman=와이먼;mariner=마리너;zotico=조티코;chacey=체이시
kowaachobee=코와추비;skeeter=스키터;redshaw=레드쇼;huck=허크;gavin=개빈;dunk=덩크;pete=피트;mammatus=마마투스;hamilton=해밀턴;providence=프로비던스;archipelago=아키펠라고;northside=노스사이드;rushwood=러시우드;lawton=로턴
oleander=올리앤더;caledonia=칼레도니아;futo=푸토;nightblade=나이트블레이드;herbie=허비;sandking=샌드킹;rumpo=럼포;futo=푸토;mustang=머스탱;wheelchair=휠체어
`);
// Words that signal sentence grammar. If one stays untranslated, word-by-word output would read
// wrong, so koName() returns '' for that name (its translated words still feed search).
const STOP=new Set('under a an of in on at for to with by from and or your you his her their my me i is are was be it its this that these those into onto off up down out over about after before behind back two help save gone let not no all as'.split(' '));

// ---- name analysis ------------------------------------------------------------------------
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const phraseKeys=[...PHRASE.keys()].sort((a,b)=>b.length-a.length);
// No lookbehind (unsupported before iOS 16.4): the char before a phrase is captured in group 1.
const PHRASE_RE=new RegExp(`(^|[^\\p{L}\\p{N}])(${phraseKeys.map(esc).join('|')})(?![\\p{L}\\p{N}])`,'giu');
// -> [plain, phrase, plain, phrase, ..., plain] like String#split with one capture group
function splitPhrases(s){
  const parts=[];let last=0,m;PHRASE_RE.lastIndex=0;
  while((m=PHRASE_RE.exec(s))){const st=m.index+m[1].length;parts.push(s.slice(last,st),m[2]);last=st+m[2].length;PHRASE_RE.lastIndex=last}
  parts.push(s.slice(last));return parts;
}
const TOKEN_RE=/([\p{L}\p{N}][\p{L}\p{N}\p{M}'$]*(?:[-.&][\p{L}\p{N}][\p{L}\p{N}\p{M}'$]*)*\.?)/u;
const HANGUL=/[가-힣]/;
const hasDigit=/\p{N}/u, acronym=/^[A-Z][A-Z&$.]+$/;

function lookup(t){
  // returns Korean string, '' (drop), '@' (keep as is) or undefined (unknown)
  if(CASED.has(t))return CASED.get(t);
  const l=t.toLowerCase();
  if(WORD.has(l))return WORD.get(l);
  if(l.endsWith('.')){const v=lookup(t.slice(0,-1));if(v!==undefined)return v}
  return undefined;
}
function word(t,followed){
  // -> {ko, need, hit, stop}. followed: another word comes right after (decides possessive form)
  let v=lookup(t);
  if(v===undefined&&(hasDigit.test(t)||/^\p{Lu}$/u.test(t)))return {ko:t,need:0,hit:0};
  if(v===undefined){
    // possessive: "Randy's request" -> 랜디의 요청 ; name-final brand "Alderney Joe's" -> 올더니 조스
    const m=t.match(/^(.+?)'(s?)$/);
    if(m){const b=lookup(m[1]);if(b!==undefined&&b!==''&&b!=='@')v=followed?b+'의':b+(m[2]?'스':'')}
  }
  if(v===undefined&&t.includes('-')){const ps=t.split('-').map(lookup);if(ps.every(p=>p!==undefined&&p!==''))v=ps.map((p,i)=>p==='@'?t.split('-')[i]:p).join('-')}
  if(v===undefined&&acronym.test(t))v='@';
  if(v===undefined)return {ko:t,need:1,hit:0,stop:STOP.has(t.toLowerCase())};
  return {ko:v==='@'?t:v,need:1,hit:1};
}
const cache=new Map();
function analyze(name){
  let a=cache.get(name);if(a)return a;
  const s=String(name||'').replace(/[’‘]/g,"'").normalize('NFC');
  const whole=NAME.get(s.toLowerCase());
  if(whole!==undefined){a={ko:whole,words:[whole],need:1,hit:1,stop:false}}
  else{
    let out='',need=0,hit=0,stop=false;const words=[];
    const parts=splitPhrases(s);
    for(let i=0;i<parts.length;i++){
      if(i%2){const k=PHRASE.get(parts[i].toLowerCase());out+=k;words.push(k);need++;hit++;continue}
      const segs=parts[i].split(TOKEN_RE);
      for(let j=0;j<segs.length;j++){
        const seg=segs[j];
        if(j%2===0){out+=seg;continue}
        const followed=(j+2<segs.length&&/^\s+$/.test(segs[j+1]))||(j+2>=segs.length&&i+1<parts.length&&/^\s+$/.test(segs[j+1]||''));
        const w=word(seg,followed);out+=w.ko;need+=w.need;hit+=w.hit;if(w.stop)stop=true;if(w.hit&&HANGUL.test(w.ko))words.push(w.ko);
      }
    }
    out=out.replace(/\s+/g,' ').replace(/\(\s+/g,'(').replace(/\s+\)/g,')').replace(/^[\s:,-]+/,'').trim();
    a={ko:out,words,need,hit,stop};
  }
  a.display=HANGUL.test(a.ko)&&!a.stop&&a.hit*2>=a.need?a.ko:'';
  cache.set(name,a);return a;
}

// ---- public API ---------------------------------------------------------------------------
/** Korean name of an area ('Vice City' -> '바이스 시티'); '' if unknown. Case-insensitive. */
export function koArea(area){return area?AREA.get(String(area).trim().toLowerCase())||'':''}
/** Korean label for the record's `type`; '' if unknown. */
export function koType(r){return r&&r.type?TYPE.get(r.type.trim().toLowerCase().replace(/’/g,"'"))||'':''}
/** Korean reading of the record's name for display next to the English original; '' when none. */
export function koName(r){return r&&r.name?analyze(r.name).display:''}
/** Coverage details for one name (used by checks/docs): {ko, need, hit, stop, display}. */
export function koNameInfo(name){return analyze(name)}

const CHO='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
/**
 * Initial consonants: each Hangul syllable -> its 초성; Hangul compatibility jamo (ㄱ..ㅣ) kept;
 * whitespace collapsed to one space; every other character (Latin, digits, punctuation) dropped.
 * chosung('바이스 시티 Narcos 카드') === 'ㅂㅇㅅ ㅅㅌ ㅋㄷ'
 */
export function chosung(s){
  s=String(s||'');let o='',sp=false;
  for(let i=0;i<s.length;i++){
    const c=s.charCodeAt(i);
    if(c>=0xAC00&&c<=0xD7A3){if(sp&&o)o+=' ';sp=false;o+=CHO[((c-0xAC00)/588)|0]}
    else if(c>=0x3131&&c<=0x3163){if(sp&&o)o+=' ';sp=false;o+=s[i]}
    else if(c===32||c===9||c===10)sp=true;
  }
  return o;
}

const stripMarks=s=>/[^\x00-\x7f]/.test(s)?s.normalize('NFD').replace(/\p{M}/gu,''):s;
const groupKo=new Map(groups.map(g=>[g.id,g.ko]));
// Korean field -> its search lines (text, text without spaces, 초성 without spaces). Most fields
// (kind/group/type/area labels) repeat across thousands of records, so this is memoised.
const koLinesCache=new Map();
function koLines(k){
  let v=koLinesCache.get(k);if(v!==undefined)return v;
  const lo=k.toLowerCase(),flat=lo.replace(/\s+/g,''),c=chosung(k).replace(/ /g,'');
  v=lo;if(flat!==lo)v+='\n'+flat;if(c)v+='\n'+c;
  koLinesCache.set(k,v);return v;
}
/**
 * Lowercase search haystack, one field per line (so tokens never match across fields):
 * English name/type/area (+ accent-free copy), Korean kind and group labels, koType,
 * koArea, the Korean name reading (or its translated words when no full reading is shown),
 * each Korean field also without spaces and as 초성 without spaces.
 */
export function searchText(r){
  const name=String(r.name||'');
  const en=[name,r.type,r.area].filter(Boolean);
  const plain=stripMarks(name);if(plain!==name)en.push(plain);
  const a=analyze(name);
  const ko=[kinds[r.kind],groupKo.get(r.group),koType(r),koArea(r.area),a.display||a.words.join(' ')];
  let out=en.join('\n').toLowerCase();
  for(const k of ko)if(k)out+='\n'+koLines(k);
  return out;
}
/** Query -> lowercase tokens; a record matches when every token is a substring of searchText(r). */
export function queryTokens(q){return String(q||'').normalize('NFC').toLowerCase().trim().split(/\s+/).filter(Boolean)}
