<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth je fork <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a>a za rad na više zadataka u istom projektu.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">Izdanje i SHA-256</a>
</p>

<p align="center">
  <a href="README.en.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![Dvije nezavisne sesije Codebertha s različitim primaocima i nacrtima u istom prozoru](docs/images/split.png)

U jednoj sesiji mijenjate pretragu, a u drugoj provjeravate rute: otvorite ih jednu pored druge, u svakoj ostavite zaseban nacrt i pogledajte PR susjednog zadatka ne napuštajući trenutni.

## Šta se promijenilo u odnosu na OpenCode v2.5.0

| Kada vam to treba | Šta Codeberth dodaje |
|---|---|
| Dva zadatka odvijaju se paralelno | Potpune sesije jedna pored druge. Svaka ima svoj uređivač, primaoca i bočne kartice; širine panela i nacrti se čuvaju. |
| Treba vam pojašnjenje odgovora, ali ste već napisali glavno pitanje | Bočni razgovor o označenom citatu. Iz njega možete prenijeti tačno jedan odlomak u glavni nacrt, bez prenošenja cijele prepiske. |
| Za susjedni zadatak spreman je pull request | Kartica PR-a odmah uz red sa sesijom: vidite status i link bez promjene aktivnog razgovora. |
| Prelazite s drugog alata | Čarobnjak objedinjuje odabrane razgovore iz više izvora u jedan projekt. Pravila i bilješke prenose se zasebno, uz pretpregled. |
| Više modela mora poznavati pravila projekta | Uređivač datoteke s uputama i memorija kojom upravljate, s ličnim i projektnim područjem. Vi birate šta ćete sačuvati i proslijediti modelima. |
| S agentom provjeravate iOS aplikaciju | Eksperimentalni panel simulatora prikazuje ekran uživo pored razgovora. Agentu predajete upravljanje zasebnom radnjom. |

OpenCode omogućava izbor modela, pokretanje alata i korištenje MCP-a te upravlja dozvolama. Ova izvedenica ostaje kompatibilna sa zajedničkom lokalnom historijom; glavne promjene odnose se na radni prozor, prijenos podataka i upravljanje kontekstom.

![Bočno pojašnjenje o praznom upitu za pretragu pored glavnog zadatka u projektu „Atlas“](docs/images/side-chat.png)

## Dokumentacija

| Šta trebate uraditi | Gdje pogledati |
|---|---|
| Početi s radom, instalirati ili ažurirati aplikaciju | [Instalacija i prvo pokretanje](docs/guide.bs.md) |
| Upoznati alate u radnom prozoru | [Mogućnosti](#features) · [Galerija](#gallery) |
| Prenijeti prepisku, pravila i bilješke | [Uvoz i memorija](docs/guide.bs.md#import) |
| Saznati gdje se nalaze historija, postavke i alati | [Arhitektura, tehnološki skup i struktura projekta](docs/architecture.bs.md) |

## Za pregled koda

Osnova izvedenice je [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). Na [provjerenom presjeku grane `main`](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a) razlika iznosi **408 datoteka, +15 235 / −10 693 redova**. U broj su uračunati dokumentacija, testovi, generirani klijent i uklonjeni radni tokovi iz izvornog projekta.

CLI se gradi iz izvornog koda ove iste izvedenice i isporučuje se unutar aplikacije. U javnom repozitoriju nema GitHub Actions radnih tokova za Codeberth; linteri, provjera tipova i odabrani testovi pokreću se lokalno. Postotak pokrivenosti testovima nije objavljen.

[Mapa izmjena, naredbe za poređenje i linkovi na testove](docs/architecture.bs.md#compare-with-opencode)

<a name="features"></a>

## Mogućnosti

### Projekti i paralelni zadaci

- Pronađite sesiju pretragom, otvorite neku od nedavnih ili zakačite projekt. Odjeljak „U toku“ okuplja aktivne zadatke i nepregledane rezultate; filter „Traže odgovor“ pomaže vam da pronađete zahtjeve koji čekaju odluku.
- Otvorite sesiju pored trenutne. Svaki panel ima svoj razgovor, polje za unos, nacrt i bočne kartice. Širinu možete mijenjati pomicanjem razdjelnika. U uskom prozoru i dalje se možete prebacivati između otvorenih panela; kad proširite prozor, raspored se vraća.
- Provjerite primaoca poruke pored uređivača. Grana i radna kopija pomažu vam da razlikujete dva zadatka u istom repozitoriju. Samo otvaranje razgovora u susjednom panelu ne stvara novu Git radnu kopiju.

### Prepiska, ciljevi i pojašnjenja

- Vodite glavni razgovor s agentom, odaberite model i priložite kontekst. Da biste zadatak postavili kao cilj, uključite prekidač prije slanja. Cilj možete pauzirati, nastaviti ili ukloniti.
- Označite tekst odgovora pa postavite pitanje o citatu ili otvorite bočni razgovor naredbom `/btw`. Pojašnjenja imaju zasebnu historiju i nacrte. Željeni dio odgovora možete prenijeti u glavni nacrt: tekst koji ste već napisali ostaje sačuvan, a vi odlučujete hoćete li poslati poruku.
- Nakon odgovora možete prihvatiti prijedlog za sljedeću poruku. Nakon prekida mrežne veze opcija „Nastavi“ vraća vas na zahtjev bez ponovnog slanja istog teksta.
- Pratite napredak u toku razgovora, uključujući usputne komentare. Plan, zadatke, kontekst i artefakte otvarate po potrebi, tako da ne zauzimaju stalno prostor uz uređivač.

### Datoteke, provjere i GitHub

- Iz sažetka rezultata pređite na izmjene u radnoj kopiji. U pregledu se vide grana, osnova za poređenje, spisak datoteka te dodani i obrisani redovi. Primjedba na pojedini red ostaje povezana s izvornom datotekom i diffom.
- Sažetak provjera uz odgovor prikazuje naredbe i njihove rezultate. Pomaže vam da razlikujete obavljenu provjeru od one koju je agent samo predložio.
- Linkovi na pull requestove grupisani su **po sesijama**. PR susjednog zadatka možete pogledati direktno iz navigacije. Isti se link ne prikazuje više puta; kad su metapodaci dostupni, vidi se je li PR otvoren, zatvoren ili već spojen.
- Za lokalnu datoteku možete otvoriti izvor i koristiti radnje u Finderu. U bočnom panelu možete otvoriti datoteku, terminal ili preglednik; linkovi na datoteke s GitHub Releases omogućavaju preuzimanje.

### Upute, memorija i prelazak s drugih alata

- U uređivaču projekta možete otvoriti postojeći `AGENTS.md`, koristiti podržanu zamjenu `CLAUDE.md` ili kreirati pravila. Ako se datoteka izmijeni izvan uređivača, on vas upozorava na sukob.
- Bilješke u memoriji mogu biti lične ili projektne. Slanje zapisa modelu možete isključiti. Prijedlog iz razgovora možete izmijeniti, prihvatiti ili odbiti; sam prijedlog ništa ne upisuje u memoriju.
- Čarobnjak za prijenos prihvata historiju iz alata Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor i Antigravity, kao i podržani prenosivi JSON. Memoriju i upute birate zasebno u pretpregledu. [Kako funkcioniše prijenos →](docs/guide.bs.md#import)

**Čarobnjak za prijenos razgovora.** Za projekt „Atlas“ odabrana su dva razgovora — iz alata Claude Code i Codex. Razgovor iz Cursora neće biti uvezen.

![Čarobnjak za prijenos razgovora: odredišna mapa, tri izvora i dvije označene prepiske](docs/images/chat-import.png)

**Projektna memorija.** Pretpregled za „Atlas“ prikazuje jednu zajedničku bilješku i dvije projektne. Oznaka „Bit će uključeno u zahtjev“ pokazuje koje će zapise model dobiti.

![Postavke memorije s odabranim projektom „Atlas“ i područjima primjene bilješki](docs/images/project-memory.png)

### Razvojni alati i iOS simulator

- Klijent koristi mogućnosti OpenCodea: pružaoce modela, agente, alate, dozvole, dodatke i MCP servere. Dostupnost pojedine integracije zavisi od postavki servisa.
- Eksperimentalni panel iOS Simulatora prikazuje uređaj pored razgovora: možete odabrati uređaj i verziju iOS-a, pratiti ekran uživo te koristiti dodire i prevlačenja. Potrebni su macOS, Xcode i izvršno okruženje simulatora. Upravljanje za agenta uključuje se zasebno za odabrani uređaj i zahtijeva podešenu integraciju.
- Funkcije Codebertha dostupne su na ruskom i engleskom, uz upravljanje tastaturom i rasporede prilagođene uskom prozoru.

**Simulator pored razgovora.** Lijevo je razgovor o provjeri gesti u projektu „Atlas“, a desno je pokrenut iPhone 17 s testnom aplikacijom. Iznad ekrana uređaja vidi se dugme „Predaj upravljanje agentu“.

![Codeberth u temi „Prašnjava ruža“: razgovor o provjeri dodira i ekran simulatora iPhone 17 s iOS 27.2 u susjednom panelu](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Galerija

Snimci ekrana napravljeni su u standardnoj temi Codebertha „Prašnjava ruža“, na izmišljenom projektu „Atlas“. U glavnoj sesiji razgovara se o pretrazi kataloga, a u susjednoj o rutama. Na prvom snimku ekrana u README-u vide se oba uređivača, a iznad je prikazano bočno pojašnjenje s vlastitim poljem za unos.

**PR susjednog zadatka.** Otvorena je kartica PR-a za sesiju „Rute kataloga“, dok nacrt pitanja o pretrazi ostaje u trenutnoj sesiji.

![Pregled pull requesta susjednog razgovora sa spiska sesija](docs/images/pull-requests.png)

**Glavna sesija.** Odgovor agenta, rezultat rada i sljedeće pitanje u nacrtu.

![Razgovor „Pretraga kataloga“ s planom izmjena i neposlanom porukom](docs/images/session.png)

**Pregled radne kopije.** Odgovor ostaje lijevo, a desno su prikazani grana, osnova za poređenje i izmijenjena datoteka.

![Panel Git izmjena za src/catalog/search.ts pored razgovora o zadatku](docs/images/review.png)

## Tehnologije

| Dio | Implementacija |
|---|---|
| Desktop aplikacija | Electron, electron-vite, electron-builder |
| Sučelje | TypeScript, SolidJS, Vite, zajedničke komponente OpenCodea |
| Servis i alati | Bun, Effect, OpenCode CLI s izmjenama Codebertha |
| Lokalni podaci | SQLite, Drizzle ORM; postavke sučelja u profilu aplikacije |
| Provjere | Bun Test, Playwright, izolirani scenariji za Chromium i Electron |
| Distribucija | DMG slika za Apple Silicon; kanal za izdanja Codebertha je GitHub Releases |

[Više o slojevima aplikacije i provjerama →](docs/architecture.bs.md)

## Porijeklo i licenca

Autor izvedenice je [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Polazna verzija je OpenCode `v2.5.0`; naknadne ispravke prenose se zasebno. Izvorni projekt i njegovi saradnici: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT licenca](LICENSE).
