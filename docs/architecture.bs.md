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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Radno stablo je TypeScript monorepozitorij s Bun radnim prostorima. Osnovna verzija Buna je 1.4.4. Vite izrađuje SolidJS interfejs, electron-vite dijelove desktop aplikacije, a electron-builder paket za macOS i DMG sliku diska. CLI je uključen u paket desktop aplikacije. Korisnik ga ne mora zasebno izgraditi.

<a name="compare-with-opencode"></a>

## Kako provjeriti razlike u odnosu na OpenCode

Osnova je OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), a snimak stanja forka je `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Javna historija Codebertha počinje vlastitim komitom, pa se porede dva stabla:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Na pregled Codebertha](readme/README.bs.md)
