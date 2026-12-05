# Google og tinnatynes.com — leiðbeiningar

Síðan tengist Google-aðgangi Tinnu (**tinnatynes@tinnatynes.com**) á þrjá vegu. Allt er valfrjálst og allt er stillt í stjórnborðinu undir **Google**, þar sem sömu skref eru líka.

| | Hvað | Hvar það lifir |
|---|---|---|
| 1 | **Bókanir**: fólk velur lausan tíma og hann fer beint í dagatalið hennar (með staðfestingarpósti og Google Meet-hlekk ef vill) | Google Calendar, „Appointment schedule“ |
| 2 | **Á döfinni**: sýningar sem hún setur í dagatalið „Sýningar“ birtast sjálfkrafa á síðunni | Google Calendar + `Code.gs` |
| 3 | **Skilaboðaform**: skilaboð af síðunni koma í Gmail og safnast í Google Sheet | Gmail + Sheets + `Code.gs` |

## 1. Bókanir (5 mín)

1. Opna [Google Calendar](https://calendar.google.com) skráð inn sem tinnatynes@tinnatynes.com.
2. **Búa til → Tímaáætlun fyrir bókanir** (Create → Appointment schedule).
3. Nafn (t.d. „Spjall“), lengd, hvenær hún er laus, Google Meet ef fundir mega vera á netinu. Vista.
4. Smella á bókunina í dagatalinu → **Deila → Vefsíðu-innfelling → Innbyggt** (Share → Website embed → Inline) → afrita slóðina sem byrjar á `https://calendar.google.com/calendar/appointments/…`
5. Stjórnborð → Google → **Slóð á bókunarsíðuna** → líma → **Birta**.

Fyrir greidda Workspace-aðganga (Business Standard og upp) býður Google líka upp á greiðslur, áminningar og fleiri en eina bókunargerð. Allt slíkt er stillt í Google Calendar; síðan þarf ekkert að vita af því.

## 2.–3. Google-tengingin: sýningar og skilaboð (10 mín, einu sinni)

`Code.gs` í þessari möppu er lítið Apps Script-forrit sem keyrir **á aðgangi Tinnu**:

- `GET ?a=events` → næstu viðburðir úr dagatalinu „Sýningar“ (geymt í 5 mín).
- `POST` → sendir skilaboðin á hana sjálfa (Reply-To = sendandinn) og bætir línu í skjalið „Vefsíða — skilaboð“.
- Varnir gegn ruslpósti: falinn reitur, lágmarkstími, eitt skeyti á 2 mín frá sama netfangi, hámark 60 á dag. Það sendir aldrei póst á netfang sem einhver slær inn.

Uppsetning:

1. [script.google.com](https://script.google.com/home/projects/create) skráð inn sem tinnatynes@tinnatynes.com → nýtt verkefni.
2. Líma `Code.gs` (hnappurinn „Afrita kóðann“ í stjórnborðinu sækir hann) → nefna verkefnið → vista.
3. Velja `setup` → ▶ Run → samþykkja leyfin. Býr til dagatalið og skjalið.
4. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy.
5. Afrita Web app URL (endar á `/exec`) → stjórnborð → Google → **Slóð á Google-tenginguna** → **Prófa tenginguna** → **Birta**.

Ef kóðanum er breytt seinna: Deploy → Manage deployments → ✏️ → Version: New version. Slóðin helst.

**Notkun:** Sýning er sett í dagatalið „Sýningar“ (líka úr símanum). Heiti, tími og staður birtast á síðunni. Fyrsti hlekkurinn í lýsingunni verður „Nánar“-hnappur, restin af lýsingunni stutt lýsing.

## 4. Lénið tinnatynes.com (fyrir þann sem á Porkbun-aðganginn)

Lénið er hjá **Porkbun**. Í dag vísar það á „parking“-síðu Porkbun, og þar er líka stjörnu-færsla (`*`) sem skemmir fyrir póst-auðkenningu. Í Porkbun → Domain Management → tinnatynes.com → **DNS**:

**Eyða:** ALIAS/A-færslum fyrir `tinnatynes.com` sem vísa á Porkbun (`pixie.porkbun.com` / 207.207.210.x), CNAME fyrir `*` og `www` sem vísa á `uixie.porkbun.com`. **Ekki** snerta MX (`smtp.google.com`) eða TXT `google-site-verification` / `v=spf1…`.

**Bæta við — vefsíðan (GitHub Pages):**

| Tegund | Host | Gildi |
|---|---|---|
| A | *(autt)* | 185.199.108.153 |
| A | *(autt)* | 185.199.109.153 |
| A | *(autt)* | 185.199.110.153 |
| A | *(autt)* | 185.199.111.153 |
| CNAME | www | gunnitynes.github.io |

Svo, í GitHub: repo → Settings → Pages → Custom domain: `tinnatynes.com` → Save, og haka við **Enforce HTTPS** þegar það verður hægt (getur tekið allt að sólarhring). Gamla slóðin gunnitynes.github.io/tinna-tynes vísar þá sjálfkrafa áfram.

Athugið: stjórnborðið verður þá á `tinnatynes.com/admin/` og þarf að skrá sig inn þar einu sinni aftur (lykillinn er geymdur fyrir hverja slóð).

**Bæta við — póstur sem lendir ekki í ruslinu:**

| Tegund | Host | Gildi |
|---|---|---|
| TXT | google._domainkey | *(DKIM-lykillinn úr Google Admin → Apps → Google Workspace → Gmail → Authenticate email → Generate new record; svo „Start authentication“ þar þegar færslan er komin)* |
| TXT | _dmarc | `v=DMARC1; p=none; rua=mailto:tinnatynes@tinnatynes.com` |

SPF (`v=spf1 include:_spf.google.com ~all`) er þegar rétt.

## Fleira gagnlegt úr Google

- **Google Search Console** (þegar hún kveikir á „Leyfa leitarvélum“): lénið er þegar staðfest (TXT `google-site-verification`), svo hún getur bætt `tinnatynes.com` við og séð hvernig fólk finnur síðuna.
- **Google Business Profile** er óþarfi fyrir einstakling, en **Google Drive** er góður staður fyrir fréttamyndir/press kit: búa til möppu, deila „Anyone with the link“, og setja hlekkinn sem hlekk í Samband („Fréttamyndir“).
