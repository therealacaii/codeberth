# Instalacija i prvo pokretanje

Prvo izdanje Codebertha namijenjeno je za **Mac s čipom Apple Silicon**. Instalacijska datoteka i kontrolni zbir dostupni su u odjeljku [Izdanja](https://github.com/therealacaii/codeberth/releases). Korisnik ne mora instalirati Git, Bun ni zasebni CLI za OpenCode.

1. Iz odabranog izdanja preuzmite datoteku naziva `Codeberth-<версия>-arm64.dmg`. Arhive *Source code* nisu instalacijske datoteke.
2. Otvorite sliku diska i povucite Codeberth u mapu „Aplikacije“. Izbacite sliku diska i pokrenite aplikaciju iz mape „Aplikacije“.
3. Za prvo izdanje nije planirana Appleova notarizacija. Ako macOS blokira prvo pokretanje, provjerite izvor preuzimanja. Dozvola za pojedinačnu aplikaciju nalazi se pod „Postavke sistema → Privatnost i sigurnost“.
4. Otvorite mapu projekta i odaberite dostupnog pružaoca usluge i model. Možete započeti novi razgovor ili prenijeti postojeće razgovore.

## Postavljanje iOS simulatora

Otvorite panel simulatora pored razgovora. Ako Xcode još nije instaliran, kliknite na „Instaliraj Xcode iz App Storea“, zatim pokrenite Xcode i dovršite postavljanje. Ako su odabrani samo Command Line Tools, odaberite puni Xcode pod Xcode → Settings → Locations. U Codeberthu kliknite na „Osvježi listu uređaja“, a zatim na „Instaliraj alate za simulator“. Po potrebi preuzmite iOS okruženje iz panela i odaberite uređaj.

Za Gemini koristite API ključ: prijava putem Google AI Plana nije dostupna u ovom izdanju.

## Radni prozor

Odaberite projekt u navigaciji i opišite zadatak. Ako se pitanje odnosi na dio odgovora, označite taj dio i postavite pitanje u bočnom razgovoru. Da biste istovremeno radili na drugom zadatku, u njegovoj sesiji odaberite „Otvori jedan pored drugog“. To je zaseban razgovor, ali oba zadatka mogu raditi s istim datotekama: prije izmjena provjerite granu i direktorij.

Kada agent završi, otvorite sažetak provjera i odaberite „Prikaži izmjene“. Lokalni diff odnosi se na radnu kopiju, a lista PR-ova na poveznice iz odabrane sesije. To su različiti izvori: postojanje PR-a ne znači da su sve lokalne izmjene već poslane na GitHub.

<a name="import"></a>

## Prijenos podataka

U čarobnjaku za prvo pokretanje ili putem naredbe za prijenos u paleti naredbi odaberite izvor i odredišni projekt. Za prijenos historije podržani su Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity i prenosivi JSON. Čarobnjak čita podržane lokalne formate. Pri ponovnom uvozu prepoznati razgovori neće se dodati drugi put.

Prijenos razgovora, bilješki iz memorije i pravila projekta zasebne su operacije. U pregledu konteksta označite željene stavke; bilješku možete urediti prije spremanja. Sam uvoz bilješki ne uključuje njihovo slanje modelu.

- **Pravila repozitorija:** „Postavke → Projekti → željeni projekt → Osnovno“. Izmjene se spremaju u datoteku s pravilima projekta i mogu ući u Git.
- **Lična i projektna memorija:** odjeljak za personalizaciju u postavkama. Provjerite opseg zapisa i uključite korištenje memorije samo za bilješke koje želite slati modelu.
- **Zajednička historija OpenCodea:** ako se povežete s istim lokalnim servisom, njegove sesije ne morate prenositi ručno. Historija pripada servisu, a Codeberth ima vlastiti profil interfejsa.

## Ažuriranje aplikacije

U lokalnoj implementaciji Codeberth pri pokretanju provjerava vlastita izdanja na GitHubu, a zatim ih provjerava svakih 10 minuta ako je uključena automatska provjera. Za ručnu provjeru: **Postavke → Opće → Ažuriranja**.

Kada bude objavljeno novije izdanje s odgovarajućom slikom diska, odaberite **„Preuzmi ažuriranje“**. Nakon preuzimanja zatvorite Codeberth i zamijenite aplikaciju u mapi „Aplikacije“. Prvo izdanje ne uključuje automatsku instalaciju s ponovnim pokretanjem. Ažuriranjem izvornog OpenCodea ne ažurira se ni Codeberth.app: za aplikaciju je potrebno zasebno izdanje forka.

[Na pregled Codebertha](readme/README.bs.md)
