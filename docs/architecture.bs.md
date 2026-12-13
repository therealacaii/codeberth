# Kako je Codeberth ustrojen

Prozor aplikacije odvojen je od izvršavanja zadataka. Interfejs prikazuje sesije i šalje naredbe; lokalni servis čuva historiju i poziva modele i alate. Zato dva otvorena panela mogu imati nezavisne nacrte i koristiti isti servis.

| Sloj | Za šta je zadužen | Gdje se nalazi u radnom stablu |
|---|---|---|
| Ljuska desktop aplikacije | Electron prozori, integracija s macOS-om i Finderom, pokretanje servisa i povezivanje s njim te pakiranje aplikacije | `packages/desktop` |
| Interfejs | Projekti, navigacija, uređivač poruka, raspored više sesija, postavke i lokalizacija | `packages/app` |
| Tok razgovora i komponente | Poruke, rezultati alata, kontrole i tema | `packages/session-ui`, `packages/ui` |
| Alati u prozoru | Bočni razgovor, preglednik, datoteke, terminal, pregled izmjena u Gitu, kontekst, cilj, simulator i ažuriranja | `packages/gui-plugins` |
| Klijent i API | Sheme, protokol, HTTP API, klijentski zahtjevi i događaji za ažuriranje interfejsa | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Izvršavanje | Sesije, modeli, dozvole, MCP, alati, red poruka i migracije SQLitea | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Izvršna datoteka koja se isporučuje s aplikacijom i omogućava pokretanje servisa | `packages/cli` |

## Od poruke do rezultata

1. Korisnik odabire model i šalje poruku iz određenog panela. Nacrti u drugim panelima ostaju nepromijenjeni.
2. Klijent prosljeđuje servisu zahtjev s identifikatorom sesije. Servis ga stavlja u red čekanja i sprema stanje.
3. Jezgro odabire model, upute i alate dozvoljene za taj zadatak. Ručno unesena memorija uzima se u obzir u skladu s postavkama.
4. Događaji koje šalje servis ažuriraju tok razgovora. Iz rezultata možete otvoriti datoteku, provjere ili pregled radne kopije, a pitanje o citiranom odlomku možete postaviti zasebno u bočnom razgovoru.

## Gdje se čuvaju podaci

Sesije i memorija kojom se upravlja pripadaju servisu. Prilozi su povezani sa zapisima u bazi podataka i spremištem datoteka. Pravila projekta čuvaju se u samom repozitoriju. Ljuska Codebertha ima vlastiti profil interfejsa; kada se poveže s kompatibilnim zajedničkim servisom OpenCode, korisniku je vidljiva historija tog servisa. Lokalno čuvanje historije ne znači da se sadržaj generira bez veze s pružaocem usluge: obrada zahtjeva zavisi od odabranog pružaoca modela.

## Izgradnja i provjere

Radno stablo je TypeScript monorepozitorij s Bun radnim prostorima. Osnovna verzija Buna je 1.4.4. Vite izrađuje SolidJS interfejs, electron-vite dijelove desktop aplikacije, a electron-builder paket za macOS i DMG sliku diska. CLI je uključen u paket desktop aplikacije. Korisnik ga ne mora zasebno izgraditi.

<a name="compare-with-opencode"></a>

## Kako provjeriti razlike u odnosu na OpenCode

Osnova je OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), a snimak stanja forka je `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Javna historija Codebertha počinje vlastitim komitom, pa se porede dva stabla:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Područje | Broj datoteka | Odakle početi pregled |
|---|---:|---|
| `packages/app` | 149 | Navigacija, raspored sesija, uređivač i postavke |
| `packages/gui-plugins` | 60 | Bočni razgovor, pregled izmjena u Gitu, simulator i obavijesti |
| `packages/desktop` | 44 | Uvoz, profil aplikacije, pokretanje servisa i pakiranje |
| `packages/core` | 23 | Memorija, upute, sesije i pružaoci usluga |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP ugovori, obrađivači zahtjeva, shema grešaka i generirani klijent |
| `packages/session-ui`, `packages/ui` | 20 | Tok razgovora, komponente i tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Pomoćni alat za simulator, ugovor za dodatke i format verzije |
| Izvan `packages/` | 87 | Dokumentacija, slike, postavke izgradnje i uklonjeni radni tokovi iz izvornog repozitorija |

**CLI.** Codeberth je fork monorepozitorija OpenCode. Njegova [skripta za izgradnju CLI-ja](../packages/cli/script/build.ts) izrađuje izvršnu datoteku iz istog stabla iz kojeg se gradi i aplikacija. Electron uključuje `opencode-cli` i `opencode-cli.version` u [resurse aplikacije](../packages/desktop/electron-builder.config.ts). U ovom snimku stanja `packages/cli/src` identičan je onome u izvornom repozitoriju. Jedina razlika u `packages/cli` je [pomoćni dodatak za simulator](../packages/cli/script/preview-simulator-agent/index.ts). Izgrađeni servis uključuje izmjene u jezgru i serveru; za isporuku nije potrebna zakrpa gotove izvršne datoteke niti omotač oko instaliranog OpenCodea.

**Testovi.** Poređenje pokazuje da je dodano 10, izmijenjeno 42 i uklonjena 1 datoteka tipa `*.test.*` / `*.spec.*`. To je statistika datoteka; postotak pokrivenosti testovima nije objavljen. Primjeri: [razgovori jedan pored drugog i vraćanje nacrta](../packages/app/e2e/regression/new-navigation.spec.ts), [izolacija bočnih pitanja](../packages/app/e2e/regression/btw-sidebar.spec.ts), [nastavak nakon greške pružaoca usluge](../packages/app/e2e/regression/timeline-stream.spec.ts), [komponentni test razdjelnika](../packages/app/component-tests/resize-handle.spec.ts), [projektna memorija](../packages/core/test/personal-memory.test.ts), [uvoz razgovora](../packages/desktop/src/main/files/chat-import.test.ts) i [provjera ažuriranja](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linteri, provjera tipova i CI.** Iz korijenskog direktorija pokrenite `bun install --frozen-lockfile`, zatim `bun run check` (uključuje Oxlint, ast-grep i provjeru tipova paketa putem Turboa) i `bun run lint:changed "$base"` za izmijenjene TypeScript datoteke grafičkog interfejsa. Jedinični testovi pokreću se iz direktorija paketa, na primjer `cd packages/core && bun test test/personal-memory.test.ts`. U javnom repozitoriju nisu konfigurirani GitHub Actions. Ako je Husky instaliran, [pre-push kuka](../.husky/pre-push) pokreće provjeru izmijenjenih datoteka linterom i opću provjeru. Izgradnja izdanja i provjera pokretanja iz DMG-a u zasebnom profilu obavljaju se lokalno. Rezultati potpunog pokretanja svih testova iz izvornog repozitorija nisu objavljeni.

[Na pregled Codebertha](readme/README.bs.md)
