<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth je nezavisna verzija aplikacije OpenCode Desktop. Radite s AI asistentom u dva razgovora sa zasebnim nacrtima i postavite dodatno pitanje bez prekidanja zadatka.

Kad se kvota iscrpi, kompatibilan model može nastaviti rad. Odredite kada promijeniti model, koliko čekati i smiju li se koristiti kartice za obnovu kvote.

**[Preuzmi · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Instalacija i prvo pokretanje](#start)**

[Русский](../../README.md) · [English](README.en.md) · Bosanski · [Svi jezici](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Dvije nezavisne sesije Codebertha s različitim primaocima i nacrtima u istom prozoru">
</picture>

[Pretplate i ograničenja](#limits) · [Mape razgovora](#folders) · [Mogućnosti](#features) · [Instalacija i prvo pokretanje](#start) · [Dokumentacija](#docs)

U jednoj sesiji mijenjate pretragu, a u drugoj provjeravate rute: otvorite ih jednu pored druge, u svakoj ostavite zaseban nacrt i pogledajte PR susjednog zadatka ne napuštajući trenutni.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Bočno pojašnjenje o praznom upitu za pretragu pored glavnog zadatka u projektu „Atlas“">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Priložite datoteke, pokušajte ponovo nakon mrežne greške ili nastavite u zasebnom razgovoru. Nacrt ostaje sa strane.

<a name="limits"></a>

## Pretplate i ograničenja

Samo pri odbijanju zbog kvote prije početka odgovora. Čekanje traži poznat rok (zadano do 15 min). Kartice samo za Codex i GLM, jedna po računu u 24 sata. Korištenje je samo simulirano.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Uravnotežena strategija za sve projekte s isključenom obnovom. Nedostupne ili nedozvoljene radnje se preskaču.">
</picture>

- **Štedljiva**: Besplatan model → Pretplata → Čekanje → Obnova
- **Uravnotežena**: Pretplata → Besplatan model → Obnova → Čekanje
- **Neprekidna**: Obnova → Pretplata → Besplatan model → Čekanje
- **Ručna**: Besplatan model / Pretplata / Čekanje / Obnova
- **Prilagođena**: ↕ Čekanje → Pretplata → Besplatan model → Obnova

Zadana je uravnotežena strategija. Kartice su isključene za svaku strategiju. Možete odabrati radnju ili odustati. Automatski način čuva jednu karticu. Promjena šalje kontekst i može koštati. Procjena po API cijenama nije račun.

Odaberite strategiju za aplikaciju, projekat, mapu ili razgovor. Mapa ne odobrava automatsku obnovu. Sljedeći zahtjev opet počinje s glavnim modelom.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Kvote i potrošnja: primjer

Za Codex je ostalo 0% petosatne i 58% sedmične kvote.

<img width="455" src="../images/quota-limits.png" alt="Za Codex je ostalo 0% petosatne i 58% sedmične kvote.">

Dnevna potrošnja tokena tokom sedam dana. Žuta linija prikazuje stopu pogodaka u kešu.

![Dnevna potrošnja tokena tokom sedam dana. Žuta linija prikazuje stopu pogodaka u kešu.](../images/quota-usage.png)

<details>
<summary>Preostale kvote za OpenAI i Anthropic.</summary>

![Preostale kvote za OpenAI i Anthropic.](../images/quota-overview.png)

Potrošnja po pružaocu usluge i žuta linija procijenjenog troška po API cijenama.

![Potrošnja po pružaocu usluge i žuta linija procijenjenog troška po API cijenama.](../images/quota-models.png)

</details>

Atlas ima dvije obnove. Prozor možete zatvoriti bez potvrde i sačuvati obje.

<img width="510" src="../images/quota-reset.png" alt="Atlas ima dvije obnove. Prozor možete zatvoriti bez potvrde i sačuvati obje.">

<a name="folders"></a>

## Mape razgovora

Grupišite razgovore bez premještanja datoteka ili spajanja historije. Po želji podijelite upute, cilj, bilješke i veze. Model i agent vrijede za nove razgovore. Strategiju možete promijeniti u razgovoru.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Kreiranje mape Dokumentacija, premještanje razgovora o pretrazi iz mape Interfejs i odabir štedljive strategije za novu mapu.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Provjerite ograničenja pretplate i vrijeme obnove ako ih pružalac usluge prikazuje. Svaki razgovor ima svoj preglednik. Uvećajte snimke ekrana u razgovoru. Sučelje je dostupno na 14 jezika.

`/btw` · Mape razgovora · Pretplate i ograničenja · Quota GUI

Poboljšano je vraćanje prozora i uređeni su ruski i engleski tekstovi. [Izdanja](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Instalacija i prvo pokretanje

Bez Developer ID potpisa i Appleove ovjere. Usluga u oblaku može tražiti račun, ključ i plaćanje. GitHub nije obavezan. Historija se čuva lokalno. Usluga u oblaku prima upit i kontekst. Pravila pristupa mogu tražiti potvrdu.

Otvorite sliku diska i povucite Codeberth u mapu „Aplikacije“. Izbacite sliku diska i pokrenite aplikaciju iz mape „Aplikacije“. Otvorite mapu projekta i odaberite dostupnog pružaoca usluge i model. Možete započeti novi razgovor ili prenijeti postojeće razgovore.

> Objasni šta je u ovoj mapi i od koje datoteke da počnem. Ništa ne mijenjaj.

[Instalacija i prvo pokretanje](../guide.bs.md)

## Šta se promijenilo u odnosu na OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Kada vam to treba | Šta Codeberth dodaje |
|---|---|
| Dva zadatka odvijaju se paralelno | Potpune sesije jedna pored druge. Svaka ima svoj uređivač, primaoca i bočne kartice; širine panela i nacrti se čuvaju. |
| Treba vam pojašnjenje odgovora, ali ste već napisali glavno pitanje | Bočni razgovor o označenom citatu. Iz njega možete prenijeti tačno jedan odlomak u glavni nacrt, bez prenošenja cijele prepiske. |
| Za susjedni zadatak spreman je pull request | Kartica PR-a odmah uz red sa sesijom: vidite status i link bez promjene aktivnog razgovora. |
| Prelazite s drugog alata | Čarobnjak objedinjuje odabrane razgovore iz više izvora u jedan projekt. Pravila i bilješke prenose se zasebno, uz pretpregled. |
| Više modela mora poznavati pravila projekta | Uređivač datoteke s uputama i memorija kojom upravljate, s ličnim i projektnim područjem. Vi birate šta ćete sačuvati i proslijediti modelima. |
| S agentom provjeravate iOS aplikaciju | Eksperimentalni panel simulatora prikazuje ekran uživo pored razgovora. Agentu predajete upravljanje zasebnom radnjom. |

OpenCode omogućava izbor modela, pokretanje alata i korištenje MCP-a te upravlja dozvolama. Ova izvedenica ostaje kompatibilna sa zajedničkom lokalnom historijom; glavne promjene odnose se na radni prozor, prijenos podataka i upravljanje kontekstom.

Status PR-a ne pokazuje jesu li automatske provjere na GitHubu prošle.

Lična i projektna memorija zahtijevaju eksperimentalnu opciju `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Dokumentacija

| Šta trebate uraditi | Gdje pogledati |
|---|---|
| Početi s radom, instalirati ili ažurirati aplikaciju | [Instalacija i prvo pokretanje](../guide.bs.md) |
| Upoznati alate u radnom prozoru | [Mogućnosti](#features) · [Galerija](#gallery) |
| Prenijeti prepisku, pravila i bilješke | [Uvoz i memorija](../guide.bs.md#import) |
| Saznati gdje se nalaze historija, postavke i alati | [Arhitektura, tehnološki skup i struktura projekta](../architecture.bs.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Za pregled koda

CLI se gradi iz izvornog koda ove iste izvedenice i isporučuje se unutar aplikacije. U javnom repozitoriju nema GitHub Actions radnih tokova za Codeberth; linteri, provjera tipova i odabrani testovi pokreću se lokalno. Postotak pokrivenosti testovima nije objavljen.

[Mapa izmjena, naredbe za poređenje i linkovi na testove](../architecture.bs.md#compare-with-opencode)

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
- Čarobnjak za prijenos prihvata historiju iz alata Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor i Antigravity, kao i podržani prenosivi JSON. Memoriju i upute birate zasebno u pretpregledu. [Kako funkcioniše prijenos →](../guide.bs.md#import)

**Čarobnjak za prijenos razgovora.** Za projekt „Atlas“ odabrana su dva razgovora — iz alata Claude Code i Codex. Razgovor iz Cursora neće biti uvezen.

![Čarobnjak za prijenos razgovora: odredišna mapa, tri izvora i dvije označene prepiske](../images/chat-import.png)

**Projektna memorija.** Pretpregled za „Atlas“ prikazuje jednu zajedničku bilješku i dvije projektne. Oznaka „Bit će uključeno u zahtjev“ pokazuje koje će zapise model dobiti.

![Postavke memorije s odabranim projektom „Atlas“ i područjima primjene bilješki](../images/project-memory.png)

### Razvojni alati i iOS simulator

- Klijent koristi mogućnosti OpenCodea: pružaoce modela, agente, alate, dozvole, dodatke i MCP servere. Dostupnost pojedine integracije zavisi od postavki servisa.
- Eksperimentalni panel iOS Simulatora prikazuje uređaj pored razgovora: možete odabrati uređaj i verziju iOS-a, pratiti ekran uživo te koristiti dodire i prevlačenja. Potrebni su macOS, Xcode i izvršno okruženje simulatora. Upravljanje za agenta uključuje se zasebno za odabrani uređaj i zahtijeva podešenu integraciju.

**Simulator pored razgovora.** Lijevo je razgovor o provjeri gesti u projektu „Atlas“, a desno je pokrenut iPhone 17 s testnom aplikacijom. Iznad ekrana uređaja vidi se dugme „Predaj upravljanje agentu“.

![Codeberth u temi „Prašnjava ruža“: razgovor o provjeri dodira i ekran simulatora iPhone 17 s iOS 27.2 u susjednom panelu](../images/ios-simulator.png)

<a name="gallery"></a>

## Galerija

Snimci ekrana napravljeni su u standardnoj temi Codebertha „Prašnjava ruža“, na izmišljenom projektu „Atlas“. U glavnoj sesiji razgovara se o pretrazi kataloga, a u susjednoj o rutama. Na prvom snimku ekrana u README-u vide se oba uređivača, a iznad je prikazano bočno pojašnjenje s vlastitim poljem za unos.

**PR susjednog zadatka.** Otvorena je kartica PR-a za sesiju „Rute kataloga“, dok nacrt pitanja o pretrazi ostaje u trenutnoj sesiji.

![Pregled pull requesta susjednog razgovora sa spiska sesija](../images/pull-requests.png)

**Glavna sesija.** Odgovor agenta, rezultat rada i sljedeće pitanje u nacrtu.

![Razgovor „Pretraga kataloga“ s planom izmjena i neposlanom porukom](../images/session.png)

**Pregled radne kopije.** Odgovor ostaje lijevo, a desno su prikazani grana, osnova za poređenje i izmijenjena datoteka.

![Panel Git izmjena za src/catalog/search.ts pored razgovora o zadatku](../images/review.png)

## Tehnologije

| Dio | Implementacija |
|---|---|
| Desktop aplikacija | Electron, electron-vite, electron-builder |
| Sučelje | TypeScript, SolidJS, Vite, zajedničke komponente OpenCodea |
| Servis i alati | Bun, Effect, OpenCode CLI s izmjenama Codebertha |
| Lokalni podaci | SQLite, Drizzle ORM; postavke sučelja u profilu aplikacije |
| Provjere | Bun Test, Playwright, izolirani scenariji za Chromium i Electron |
| Distribucija | DMG slika za Apple Silicon; kanal za izdanja Codebertha je GitHub Releases |

[Više o slojevima aplikacije i provjerama →](../architecture.bs.md)

## Porijeklo i licenca

Autor izvedenice je [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Polazna verzija je OpenCode; naknadne ispravke prenose se zasebno. Izvorni projekt i njegovi saradnici: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT licenca](../../LICENSE).
