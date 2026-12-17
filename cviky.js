/* =====================================================================
   cviky.js – katalog variant planku (vlastní váha, podložka; kodaňský plank navíc židle)
   Každá varianta: id (= klíč animace v FitAnim), name, grp (skupina – viz SKUPINY),
   sh (zátěž ramene: 0 = žádná, 1 = opora o předloktí / ruce), sides (drží se zvlášť na pravé a levé straně),
   dyn (pohybová varianta – nedrží se staticky), unlock (od jaké úrovně se zařazuje),
   easy (ulehčená varianta – bere se, jen když těžší ještě není odemčená),
   alt (náhrady bez opory o ruce – pro přísné šetření ramene a tlačítko Vyměnit),
   knee (lehčí verze na kolenou – tlačítko „Forma padá“ během výdrže), vc (sada hlasových pokynů – viz HLAS),
   cues (na co si dát pozor), why (co to tělu dává).
   Pokyny k technice (pohled na podlahu, vtažené břicho, stisk hýždí a stehen, dech 4/6) a pravidlo
   „těžší se plank dělá pákou, ne časem“ vycházejí z videa Síla věku – Plank 1 minutu denně.
   V aplikaci záměrně NEJSOU planky na natažených pažích, přechody do kliku ani výdrže s paží nad hlavou (rameno).
   ===================================================================== */
window.CVIKY = (function () {
  var SKUPINY = [
    ['predni', '🧱 Přední strana – břicho'],
    ['bocni', '↔️ Boky a šikmé břicho'],
    ['zadni', '🍑 Zadní řetězec – záda a hýždě'],
    ['rot', '⚖️ Antirotace a stabilita'],
    ['trisla', '⚽ Třísla'],
    ['dyn', '🔥 Dynamické'],
    ['bezrukou', '🦾 Bez opory o ruce'],
    ['nohy', '🦵 Nohy – výdrž']
  ];

  /* krátké hlasové pokyny během výdrže (střídají se po 10 s) */
  var HLAS = {
    prone: ['Pohled na podlahu mezi ruce.', 'Jemně vtáhni břicho.', 'Stiskni hýždě a stehna k sobě.', 'Boky v rovině, neprohýbej se.', 'Dýchej pomalu, výdech delší.'],
    side: ['Boky nahoru, tělo v jedné linii.', 'Jemně vtáhni břicho.', 'Dýchej pomalu, výdech delší.', 'Rameno nad loktem.'],
    back: ['Stiskni hýždě.', 'Žebra dolů, bedra neprohýbej.', 'Dýchej pomalu, výdech delší.'],
    prsa: ['Krk v prodloužení, pohled do podložky.', 'Stiskni hýždě.', 'Dýchej pomalu, výdech delší.'],
    supine: ['Bedra přitisknutá k zemi.', 'Jemně vtáhni břicho.', 'Dýchej pomalu, výdech delší.'],
    bok: ['Špička míří dopředu.', 'Boky nad sebou.', 'Dýchej pomalu.'],
    wall: ['Záda celá na zdi.', 'Kolena nad kotníky.', 'Dýchej pomalu, výdech delší.']
  };

  var L = [
    /* ---------------- přední strana ---------------- */
    { id: 'plank-kolena', name: 'Plank na kolenou', vc: 'prone', grp: 'predni', sh: 1, unlock: -99, easy: true, alt: ['dead-bug'],
      cues: ['Lokty pod rameny, kolena na podložce', 'Od kolen po hlavu jedna rovná linie, pohled na podlahu mezi ruce', 'Stiskni hýždě, jemně vtáhni břicho', 'Dýchej: nádech na 4, výdech na 6'],
      why: 'Stejné zpevnění břicha jako klasický plank, jen s kratší pákou – ideální na rozjezd a v těžší dny.' },
    { id: 'plank', name: 'Plank na předloktích', knee: 'plank-kolena', vc: 'prone', grp: 'predni', sh: 1, unlock: 0, alt: ['hollow', 'dead-bug'],
      cues: ['Lokty pod rameny, pohled na podlahu mezi ruce (ne před sebe)', 'Tělo jako pravítko od hlavy po paty – boky neklesají ani nestoupají', 'Jemně vtáhni břicho, jako když zapínáš těsné kalhoty', 'Stiskni hýždě a vnitřní strany stehen k sobě', 'Dýchej: nádech na 4, výdech na 6 – dech nezadržuj'],
      why: 'Základ: přímý břišní sval a hluboký stabilizační systém. Drží páteř a pánev pevně při běhu, soubojích i sezení.' },
    { id: 'plank-rkc', name: 'Aktivní plank (maximální napětí)', knee: 'plank-kolena', vc: 'prone', grp: 'predni', sh: 1, unlock: 2, alt: ['hollow', 'dead-bug'],
      cues: ['Lokty táhni po podložce směrem ke špičkám (nepohnou se)', 'Zatni hýždě a stehna k sobě, co to jde', 'Ruce v pěst, podsaď pánev, pohled na podlahu', 'I tady dýchej – krátce, ale pravidelně'],
      why: 'Stejná poloha, ale několikrát vyšší zapojení břicha, hýždí a širokého svalu zad. 20 s tady vydá za minutu obyčejného planku.' },
    { id: 'plank-dlouhy', name: 'Plank s lokty vpředu (dlouhá páka)', knee: 'plank-kolena', vc: 'prone', grp: 'predni', sh: 1, unlock: 10, alt: ['hollow', 'dead-bug'],
      cues: ['Lokty asi o dlaň před rameny', 'Bedra se nesmí prohnout – podsaď pánev', 'Jakmile se bedra prohnou, vrať lokty pod ramena'],
      why: 'Delší páka = mnohem větší nárok na břicho bez přidávání času. Nejtěžší statická varianta v aplikaci.' },

    /* ---------------- boky a šikmé břicho ---------------- */
    { id: 'bocni-plank-kolena', name: 'Boční plank na kolenou', vc: 'side', grp: 'bocni', sh: 1, sides: true, unlock: -99, easy: true, alt: ['unozovani'],
      cues: ['Loket pod ramenem, kolena pokrčená za tělem', 'Zvedni boky – od kolen po hlavu rovná linie', 'Boky tlač dopředu, nevysazuj zadek'],
      why: 'Šikmé břišní svaly a čtyřhranný sval bederní s menší zátěží – lehčí cesta k bočnímu planku.' },
    { id: 'bocni-plank', name: 'Boční plank na předloktí', knee: 'bocni-plank-kolena', vc: 'side', grp: 'bocni', sh: 1, sides: true, unlock: 0, alt: ['unozovani'],
      cues: ['Loket pod ramenem, nohy na sobě', 'Boky nahoru, tělo v jedné linii', 'Horní ruka v bok, hrudník otevřený'],
      why: 'Boční řetězec: šikmé břicho, čtyřhranný sval bederní a střední hýžďový sval. Chrání bedra a drží pánev při každém kroku.' },
    { id: 'bocni-plank-poklesy', name: 'Boční plank s poklesy boků', knee: 'bocni-plank-kolena', vc: 'side', grp: 'bocni', sh: 1, sides: true, dyn: true, unlock: 3, alt: ['unozovani'],
      cues: ['Z bočního planku spusť boky těsně nad podložku', 'Bokem se zase vytlač nahoru, klidně kousek nad rovinu', 'Pomalu a plynule, tělo se nepřetáčí'],
      why: 'Šikmé břicho v pohybu a v plném rozsahu – síla pro úklony, obraty a souboje ramenem na rameno.' },
    { id: 'bocni-plank-noha', name: 'Boční plank se zvednutou nohou', knee: 'bocni-plank-kolena', vc: 'side', grp: 'bocni', sh: 1, sides: true, unlock: 8, alt: ['unozovani'],
      cues: ['V bočním planku zvedni horní nohu asi do výšky boků', 'Špička míří dopředu, ne ke stropu', 'Boky nesmí klesnout'],
      why: 'Přidává střední hýžďový sval obou nohou naráz – stabilita pánve a kolene při stoji na jedné noze.' },

    /* ---------------- zadní řetězec ---------------- */
    { id: 'most-vydrz', name: 'Most – výdrž', vc: 'back', grp: 'zadni', sh: 0, unlock: -99,
      cues: ['Leh na zádech, paty blízko zadku', 'Zvedni pánev, stiskni hýždě', 'Žebra dolů, neprohýbej bedra'],
      why: '„Plank zezadu“: hýždě, zadní stehna a vzpřimovače. Vyvažuje přední planky a ulevuje bedrům po sezení.' },
    { id: 'most-1noha-vydrz', name: 'Most na jedné noze – výdrž', vc: 'back', grp: 'zadni', sh: 0, sides: true, unlock: 4,
      cues: ['Jedna noha natažená vzhůru', 'Tlač patou stojné nohy, pánev vodorovně', 'Bok volné nohy nesmí klesnout'],
      why: 'Jednostranná síla hýždí a zadních stehen plus antirotace pánve – přesně to, co dělá stojná noha při kopu.' },
    { id: 'superman-vydrz', name: 'Superman – výdrž', vc: 'prsa', grp: 'zadni', sh: 0, unlock: -99,
      cues: ['Leh na břiše, ruce podél těla', 'Zvedni hrudník a nohy kousek nad zem', 'Krk v prodloužení páteře, dívej se do podložky'],
      why: 'Vzpřimovače páteře, mezilopatkové svaly a hýždě – protiváha k hrbení se u počítače, bez zátěže ramene.' },

    /* ---------------- antirotace a stabilita ---------------- */
    { id: 'bird-dog', name: 'Ptakopes – výdrž', vc: 'prone', grp: 'rot', sh: 1, sides: true, unlock: -99, easy: true, alt: ['dead-bug'],
      cues: ['Na kolenou a dlaních, záda rovná', 'Natáhni protilehlou ruku a nohu a drž', 'Pánev se netočí, ruku jen do výšky ramene'],
      why: 'Učí trup zůstat v klidu, když se hýbou končetiny – základ rovnováhy. Šetrné k zádům.' },
    { id: 'plank-noha', name: 'Plank se zvedáním nohy', knee: 'plank-kolena', vc: 'prone', grp: 'rot', sh: 1, dyn: true, unlock: 1, alt: ['dead-bug'],
      cues: ['V planku zvedni jednu nohu jen kousek nad zem', '2 vteřiny drž a vyměň nohu', 'Boky zůstávají vodorovně, zadek nejde nahoru'],
      why: 'Na třech oporách musí trup bránit přetočení – zapojí se šikmé břicho a hýždě. Lepší kontrola těla na jedné noze.' },

    /* ---------------- třísla ---------------- */
    { id: 'kopenhagen', name: 'Kodaňský plank (koleno na židli)', knee: 'bocni-plank-kolena', vc: 'side', grp: 'trisla', sh: 1, sides: true, unlock: 4, alt: ['unozovani'],
      cues: ['Leh na boku, předloktí pod ramenem', 'Horní koleno na sedáku židle', 'Zvedni boky, tělo v jedné linii'],
      why: 'Přitahovače stehna (adduktory) – nejlépe doložená prevence zranění třísel ve fotbale.' },

    /* ---------------- dynamické ---------------- */
    { id: 'plank-koleno', name: 'Plank – koleno k lokti', knee: 'plank-kolena', vc: 'prone', grp: 'dyn', sh: 1, dyn: true, unlock: 5, alt: ['dead-bug'],
      cues: ['Z planku přitáhni koleno stranou k lokti', 'Pomalu, boky zůstávají nízko', 'Střídej nohy, trup se nehoupe'],
      why: 'Šikmé břicho, ohybače kyčle a pohyblivost kyčlí v jednom – přenos síly z trupu do nohy.' },
    { id: 'plank-pila', name: 'Pila (houpání v planku)', knee: 'plank-kolena', vc: 'prone', grp: 'dyn', sh: 1, dyn: true, unlock: 6, alt: ['hollow', 'dead-bug'],
      cues: ['Přes špičky se zhoupni kousek vzad a zpět', 'Tělo pořád jako prkno', 'Vzad jen tak daleko, aby se bedra neprohnula'],
      why: 'Mění délku páky za pohybu – břicho a široký sval zad pracují pokaždé v jiném úhlu.' },

    /* ---------------- bez opory o ruce ---------------- */
    { id: 'dead-bug', name: 'Mrtvý brouk', vc: 'supine', grp: 'bezrukou', sh: 0, dyn: true, unlock: -99,
      cues: ['Bedra přitisknutá k zemi', 'Střídavě natahuj protilehlou nohu (ruce jen nízko)', 'Vydechni při natažení'],
      why: 'Stejná práce břicha jako v planku, jen na zádech a úplně bez zátěže ramene.' },
    { id: 'hollow', name: 'Lodička na zádech (hollow hold)', vc: 'supine', grp: 'bezrukou', sh: 0, unlock: 2,
      cues: ['Bedra přitisknutá k zemi', 'Ramena a nohy lehce nad zemí', 'Ruce podél těla (šetří rameno)'],
      why: '„Plank naruby“: přední řetězec v plném napětí bez opory o ruce.' },
    { id: 'unozovani', name: 'Unožování vleže na boku', vc: 'bok', grp: 'bezrukou', sh: 0, sides: true, dyn: true, unlock: -99,
      cues: ['Spodní noha pokrčená, horní natažená', 'Zvedej nohu, špička míří dopředu, ne nahoru', 'Hlava na spodní paži nebo dlani'],
      why: 'Střední hýžďový sval – boční stabilita pánve bez opory o předloktí.' },

    /* ---------------- nohy – výdrž ---------------- */
    { id: 'drep-zed', name: 'Dřep u zdi – výdrž', vc: 'wall', grp: 'nohy', sh: 0, unlock: -99,
      cues: ['Záda a hlava opřené o zeď, chodidla asi na krok před ní', 'Sjeď dolů, až budou stehna skoro vodorovně; kolena nad kotníky', 'Ruce volně podél těla – neopírej se o stehna', 'Dýchej: nádech na 4, výdech na 6'],
      why: 'Stejný princip jako plank (výdrž bez pohybu), jen pro stehna. Právě u dřepu u zdi mají studie nejsilnější důkazy, že pravidelná výdrž snižuje krevní tlak.' }
  ];

  /* Zaměření dnů – střídají se dokola. Slot: c = kandidáti od nejtěžšího (vezme se první odemčený),
     w = váha (podíl z celkového času; u variant na strany se dělí mezi pravou a levou). */
  var DNY = [
    { id: 'zaklad', name: 'Celý střed těla', emoji: '🧱', focus: 'předek, oba boky a záda',
      slots: [{ c: ['plank-dlouhy', 'plank-rkc', 'plank', 'plank-kolena'], w: 3 }, { c: ['bocni-plank', 'bocni-plank-kolena'], w: 4 }, { c: ['most-vydrz'], w: 2 }] },
    { id: 'zada', name: 'Zadní řetězec', emoji: '🍑', focus: 'hýždě, zadní stehna a záda',
      slots: [{ c: ['plank', 'plank-kolena'], w: 2 }, { c: ['most-1noha-vydrz', 'most-vydrz'], w: 3 }, { c: ['superman-vydrz'], w: 2 }, { c: ['plank-noha', 'bird-dog'], w: 3 }] },
    { id: 'boky', name: 'Boky a šikmé břicho', emoji: '↔️', focus: 'boční řetězec v pohybu i ve výdrži',
      slots: [{ c: ['bocni-plank-poklesy', 'bocni-plank', 'bocni-plank-kolena'], w: 4 }, { c: ['plank-rkc', 'plank', 'plank-kolena'], w: 2 }, { c: ['bocni-plank-noha', 'bocni-plank', 'bocni-plank-kolena'], w: 4 }] },
    { id: 'stabilita', name: 'Stabilita a antirotace', emoji: '⚖️', focus: 'trup v klidu, končetiny v pohybu',
      slots: [{ c: ['plank-noha', 'bird-dog'], w: 3 }, { c: ['hollow', 'dead-bug'], w: 2 }, { c: ['plank-koleno', 'plank', 'plank-kolena'], w: 3 }, { c: ['drep-zed'], w: 3 }] },
    { id: 'trisla', name: 'Třísla a boky', emoji: '⚽', focus: 'přitahovače a odtahovače kyčle – prevence zranění',
      slots: [{ c: ['kopenhagen', 'unozovani'], w: 4 }, { c: ['plank-rkc', 'plank', 'plank-kolena'], w: 2 }, { c: ['bocni-plank-noha', 'bocni-plank', 'bocni-plank-kolena'], w: 4 }] },
    { id: 'dynamika', name: 'Plank v pohybu', emoji: '🔥', focus: 'dynamické varianty – břicho v různých úhlech',
      slots: [{ c: ['plank-pila', 'plank-noha', 'plank', 'plank-kolena'], w: 3 }, { c: ['bocni-plank-poklesy', 'bocni-plank', 'bocni-plank-kolena'], w: 4 }, { c: ['plank-koleno', 'plank-rkc', 'plank', 'plank-kolena'], w: 3 }] },
    { id: 'vyzva', name: 'Test: jak dlouho vydržíš', emoji: '🏆', focus: 'jeden plank v čisté formě co nejdéle, nejvýš 2:00', test: true,
      slots: [{ c: ['plank', 'plank-kolena'], w: 1 }] }
  ];

  var BY = {};
  L.forEach(function (e) { e.type = 'time'; BY[e.id] = e; });
  return { list: L, by: BY, dny: DNY, skupiny: SKUPINY, hlas: HLAS };
})();
