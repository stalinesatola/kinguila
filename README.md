# Kinguila

Mini App de Telegram com as taxas de câmbio em Angola: **BNA**, **Kinguila** (mercado paralelo), **bancos comerciais** e **casa de câmbio**. Compra e venda de USD e EUR, em português, com um conversor de kwanzas.

O bot é [@kinguilabot](https://t.me/kinguilabot). O site é estático e sai no GitHub Pages. O telemóvel só lê JSON publicado no mesmo domínio; não chama o BNA nem a AngoCâmbio.

As taxas são **indicativas**. A taxa do kinguila é do mercado informal e serve só para informação. O câmbio em Angola faz-se em instituições autorizadas pelo BNA.

## Arquitectura

```
Actions (hora a hora, 06:00–21:00 Africa/Luanda, ou manual)
        │
        │  1 pedido à AngoCâmbio
        │  4 pedidos sequenciais ao BNA (um par de cada vez, sem repetir)
        ▼
data/taxas.json                         último boletim
data/historico/AAAA-MM.json             só quando os valores mudam
        │
        │  commit na main + publicação Pages no mesmo workflow
        ▼
https://stalinesatola.github.io/kinguila/
        ▲
        │  lê /kinguila/data/taxas.json
@kinguilabot  ── botão de menu «Taxas» ──► Mini App
```

Não há servidor, base de dados, webhook nem Vercel. O `GITHUB_TOKEN` que faz o commit **não** volta a disparar o workflow de Pages. Por isso a ingestão publica o site ela própria. Um push humano (merge na `main`) publica pelo workflow `GitHub Pages`.

O cartão **BNA** usa o REST oficial. Se esse REST falhar, o cartão fica com a taxa BNA que a AngoCâmbio publica. Os outros três cartões vêm só da AngoCâmbio. Se uma fonte falhar e já houver um boletim, mantém-se o valor anterior e o cartão fica marcado como desactualizado.

| Cartão | Fonte |
|---|---|
| BNA | `https://www.bna.ao/service/rest/taxas/get/taxa/referencia` (`tipocambio=b` venda, `g` compra) |
| Kinguila, bancos, casa de câmbio | `https://backend.rokesanteiro.com/api/todosanunciostaxabnabcccparaleloaprovados?include=true` |
| Reserva do cartão BNA | `taxaBNA` dessa mesma resposta |

O endpoint da AngoCâmbio só traz USD e EUR. Não pedimos mais moedas ao BNA para não multiplicar chamadas.

## Correr localmente

É preciso Node.js 22 ou superior.

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. O Vite serve `data/taxas.json` a partir da pasta `data/`.

```bash
npm test          # não chama as fontes
npm run lint
npm run build
npm run preview   # site já construído, em http://localhost:4173
npm run ingest    # uma passagem real às fontes; escreve data/
```

Fora do Telegram o ecrã usa um tema claro (ou escuro, se o sistema estiver em escuro). Dentro do Telegram usa as cores do cliente, `expand()`, o botão de voltar no conversor e vibração ao mudar de ecrã ou de taxa.

## O que tem de configurar à mão

O código não liga isto sozinho.

### 1. GitHub Pages

1. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Faça merge deste trabalho na `main` (ou volte a correr o workflow **GitHub Pages**).
3. O endereço fica `https://stalinesatola.github.io/kinguila/`.

Se o workflow pedir permissão de escrita e o push dos dados falhar: **Settings → Actions → General → Workflow permissions → Read and write permissions**.

O cron do GitHub atrasa às vezes e deixa de correr se o repositório ficar 60 dias sem actividade. Pode sempre lançar **Ingestão de taxas** à mão (**Actions → Ingestão de taxas → Run workflow**).

### 2. Bot @kinguilabot

O bot já existe: [https://t.me/kinguilabot](https://t.me/kinguilabot). Não há servidor, portanto **não configure webhook**. Se algum estiver activo, no [@BotFather](https://t.me/BotFather) use `/deletewebhook` ou, na API, `deleteWebhook`. Os comandos `/start`, `/taxas` e `/ajuda` aparecem no menu mas **não respondem** com texto: a entrada é o botão do Mini App.

No BotFather:

1. `/mybots` → **@kinguilabot** → **Bot Settings** → **Menu Button** → **Configure menu button**.
2. Texto do botão: `Taxas`.
3. URL: `https://stalinesatola.github.io/kinguila/`

Em alternativa, guarde o token do BotFather como segredo do repositório e deixe o workflow fazê-lo:

1. **Settings → Secrets and variables → Actions → New repository secret**.
2. Nome: `TELEGRAM_BOT_TOKEN`. Valor: o token. Não o ponha no git, no README nem num issue.
3. **Actions → Menu do Telegram → Run workflow**. O URL por omissão já é o do Pages.

O script chama `setChatMenuButton` e `setMyCommands`. Não escreve o token nos logs.

### 3. Antes de divulgar

A API da AngoCâmbio não é documentada. Convém pedir autorização de uso informativo a `suporte@angocambio.com`, com o nome do projecto e a atribuição da fonte. Se o acesso for recusado, os cartões que dependem dela deixam de actualizar e o BNA oficial continua.

## Horário da ingestão

`0 5-20 * * *` em UTC: das **06:00 às 21:00** em Luanda (UTC+1, sem horário de Verão), ao minuto 0 de cada hora. Cada corrida identifica-se com o User-Agent `Kinguila/0.1`, espera no máximo 15 segundos por pedido e não repete um pedido falhado.

`data/taxas.json` actualiza a hora da verificação em todas as corridas. `data/historico/AAAA-MM.json` só ganha uma linha quando compra, venda ou a data da fonte mudam. As horas da AngoCâmbio vêm sem fuso; tratamo-las como hora de Luanda.

## Aviso mostrado na app

> As taxas são indicativas e podem estar desactualizadas. A taxa do BNA é a de referência oficial. As taxas de bancos comerciais, casas de câmbio e kinguila são recolhidas a partir de fontes públicas e não constituem oferta de transacção. Em Angola, o câmbio deve ser feito apenas em instituições autorizadas pelo BNA. A comercialização de moeda por entidades não credenciadas é ilegal. Fontes: Banco Nacional de Angola (bna.ao) e AngoCâmbio (angocambio.ao).

## Testes

Os testes em `tests/` usam respostas gravadas em `tests/fixtures/` (recolha de 3 de Dezembro de 2026). A CI (`lint`, testes e build) corre em cada pull request e não fala com as fontes.
