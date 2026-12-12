# Carte — carte fedeltà di famiglia

Web app per iPhone: lista delle carte, aggiunta con scansione (fotocamera o screenshot), eliminazione.
I dati stanno in `carte.json` in un repository GitHub **privato**; questa pagina (pubblica) non contiene dati.

## Setup (una volta, ~10 minuti)

1. **Repo dati (privato)** — su GitHub crea `carte-dati`, visibilità **Private**, senza file. L'app crea `carte.json` alla prima carta salvata.
2. **Repo app (pubblico)** — crea `carte`, visibilità Public, e carica tutti i file di questa cartella.
   Poi *Settings → Pages → Source: Deploy from a branch → `main` / root*. Dopo 1-2 minuti l'app è su
   `https://bravewolfalex.github.io/carte/`.
3. **Token** — *Settings (profilo) → Developer settings → Personal access tokens → Fine-grained tokens → Generate*:
   - Repository access: **Only select repositories → `carte-dati`**
   - Permissions → Repository → **Contents: Read and write** (nient'altro)
   - Scadenza: la più lunga che accetti; metti un promemoria per rinnovarlo.
4. **iPhone** — apri l'URL in Safari → Condividi → **Aggiungi alla schermata Home**. Apri l'app dall'icona,
   incolla il token in Impostazioni → *Salva e collega*.
5. **Famiglia** — manda il token con AirDrop o dal password manager; ognuno ripete il punto 4.

## Migrazione da Klarna

Klarna non esporta le carte. In Klarna apri ogni carta e fai uno screenshot del codice; poi in Carte:
*+ Aggiungi → Da foto*, seleziona tutti gli screenshot insieme e dai un nome a ciascuna.
Prova le carte principali in cassa prima di buttare la plastica.

## Note

- Le modifiche rileggono sempre l'ultima versione del file: se due persone salvano insieme non si perde nulla.
- Offline mostra le carte salvate sul telefono; per aggiungere o eliminare serve la rete.
- La storia delle modifiche è nella cronologia dei commit di `carte-dati` (si può ripristinare tutto).
- Il token è salvato nel telefono (localStorage). Se un telefono si perde: revoca il token su GitHub e generane uno nuovo.
- Per aggiornare l'app: sostituisci i file nel repo `carte`; i telefoni prendono la nuova versione alla seconda apertura.
