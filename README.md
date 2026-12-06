# Kinguila

Mini App de Telegram com as taxas de câmbio em Angola: **BNA**, **Kinguila** (mercado paralelo), **bancos comerciais** e **casa de câmbio**. Compra e venda de USD e EUR, em português, com um conversor de kwanzas.

O bot é [@kinguilabot](https://t.me/kinguilabot). Dentro do Telegram o Mini App é [https://app9273090491.tgcloud.ai/](https://app9273090491.tgcloud.ai/) e pede as taxas ao endpoint `taxas`. O `/start` abre esse endereço. Num browser normal lê o JSON do GitHub Pages. O telemóvel nunca chama o BNA nem a AngoCâmbio.

As taxas são **indicativas**. Os cartões de bancos, casa de câmbio e kinguila são estimativas sobre a taxa oficial do BNA. A taxa do kinguila não é uma oferta. O câmbio em Angola faz-se em instituições autorizadas pelo BNA.

## Arquitectura

```
Actions (hora a hora, 06:00–21:00 Africa/Luanda, ou manual)
        │
        │  4 pedidos sequenciais ao BNA (um par de cada vez, sem repetir)
        │  AngoCâmbio só se o BNA não devolver USD e EUR, compra e venda
        ▼
config/spreads.json                    margens calibradas
data/taxas.json                        último boletim
data/historico/AAAA-MM.json            só quando os valores mudam
        │
        │  commit na main + publicação Pages no mesmo workflow
        ▼
https://stalinesatola.github.io/kinguila/
        ▲
        │  lê /kinguila/data/taxas.json
@kinguilabot  ── botão de menu «Taxas» ──► Mini App
```

Não há servidor, base de dados, webhook nem Vercel. O `GITHUB_TOKEN` que faz o commit **não** volta a disparar o workflow de Pages. Por isso a ingestão publica o site ela própria. Um push humano (merge na `main`) publica pelo workflow `GitHub Pages`.

O cartão **BNA** usa o REST oficial. Os outros são `taxa oficial × (1 + margem)`, arredondados a 3 casas, com o rótulo «Estimativa com base no BNA». Se o BNA falhar, o cartão BNA fica com a `taxaBNA` da AngoCâmbio e bancos, casa e kinguila ficam com os valores que ela publicou. O **Digital** continua a ser estimativa, agora sobre essa taxa BNA de recurso, porque não há cotação digital na AngoCâmbio. Se as duas fontes falharem e já houver boletim, mantém-se o último valor e o cartão fica desactualizado.

| Cartão | Quando o BNA responde | Quando o BNA falha |
|---|---|---|
| BNA | REST oficial (`tipocambio=b` venda, `g` compra) | `taxaBNA` da AngoCâmbio |
| Bancos comerciais | BNA + 0,3% na compra e + 3% na venda | valor publicado pela AngoCâmbio |
| Casa de câmbio | Taxas publicadas pela Unitransfer (compra em `#marquee-buy`, venda em `#marquee-sell`). Se a leitura falhar ou sair do intervalo face ao BNA, volta a estimativa BNA + 3,6% / + 22% | a mesma reserva: Unitransfer, senão a estimativa sobre a taxa BNA da AngoCâmbio |
| Kinguila | BNA + 9,8% na compra e + 32% na venda | valor publicado pela AngoCâmbio |
| Digital | Venda: BNA + 38,01% (100 USD a 126 000 Kz em 2026-12-06). Compra estimada pela razão compra/venda do Kinguila (1,098/1,32) | a mesma estimativa sobre a taxa BNA da AngoCâmbio |

As margens estão em `config/spreads.json`, calibradas em **2026-12-02** com USD e EUR. O **rand (ZAR)** usa as mesmas margens sobre a taxa oficial do BNA (`moeda=zar`). A AngoCâmbio não publica ZAR nesse boletim, por isso não há reserva para o rand: se o REST do ZAR falhar, o cartão fica sem esse valor (ou com o último que já tínhamos).

## Como a AngoCâmbio chega aos outros câmbios

O site é uma SPA Angular. O módulo da página inicial (`PesquisarCambioModule`, chunk `4-es2015`) não faz contas: pede `GET /api/todosanunciostaxabnabcccparaleloaprovados?include=true` e mostra o campo `preco` de cada anúncio. As instituições activas são quatro categorias (`BNA`, `Banco Comercial`, `Casa de Câmbio`, `Câmbio Paralelo`), não uma lista de bancos. O gráfico (`/api/taxaCambiobna_bc_cc_cp_grafico`) e o endpoint do paralelo mais baixo exigem sessão; a resposta pública é uma página de erro do Laravel.

No boletim de 2026-12-02 18:00:10, e também na `taxaAnterior` desse boletim, os três cartões são uma margem fixa sobre o BNA **que a AngoCâmbio guardou**, igual em USD e EUR:

| Cartão | Compra | Venda |
|---|---:|---:|
| Bancos comerciais | +0,3% | +3% |
| Casa de câmbio | +3,6% | +22% |
| Kinguila (paralelo) | +9,8% | +32% |

Exemplo: 913 × 1,32 = 1205,16 e 1018,889 × 1,32 = 1344,933. A casa de câmbio em EUR venda fica a 0,001 Kz da conta (1243,044 publicado, 1243,045 com arredondamento half-up a 3 casas). Não é uma média de anúncios soltos: uma média não cai em percentagens redondas dos dois lados, nas duas moedas, no preço actual e no anterior. O browser não aplica a fórmula; o valor já vem gravado. Não dá para ver o job Laravel que escreve estas linhas. Se mudarem as margens, `config/spreads.json` tem de ser recalibrado. O EUR oficial de 3 de Dezembro (988,6877) ainda não estava nesse boletim (lá o BNA em EUR continuava 1018,889, de 2 de Dezembro). Por isso a estimativa feita com o REST oficial acompanha o BNA no próprio dia, e a AngoCâmbio só entra quando esse REST falha.

## Telegram Serverless

O backend do bot e o Mini App vivem em `tgcloud/` e são publicados com a CLI `@tgcloud/cli` (0.2). Essa versão **não tem** o subcomando `tgcloud deploy`. O deploy é `npx tgcloud push`. O script `npm run deploy` gera o motor, faz o build do Vite com `base` `/` e depois faz `push`.

```
Telegram  -- mensagem -->  handlers/message.js   /start  /taxas  /ajuda
Mini App  -- Serverless.call('taxas') -->  endpoints/taxas.js
                                              │
                                              │  cache SQLite, 60 min
                                              ▼
                                         BNA (4 pedidos)
                                         AngoCâmbio só se o BNA falhar
```

Não há cron na plataforma. Cada `/taxas` e cada abertura do Mini App renovam o boletim se a última verificação tiver uma hora ou mais. O histórico fica na tabela `historico`, só quando os valores mudam. O workflow horário do GitHub **mantém-se**: alimenta o `data/taxas.json` do Pages, que é a pré-visualização no browser e a reserva se o endpoint do Telegram falhar. Não substitui a cache do bot.

O GitHub Pages também fica. O site do Telegram é servido na raiz do domínio `tgcloud.ai`; o Pages continua em `/kinguila/` para quem abre o projecto fora do Telegram.

### O que configurar

1. No [@BotFather](https://t.me/BotFather): **@kinguilabot → Serverless** e ligar a funcionalidade.
2. **Serverless → CLI Access → Access token.** É um token `app:…`, diferente do token da API do bot.
3. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**, nome `TGCLOUD_TOKEN`. Não o ponha no git.
4. Faça merge e deixe o workflow **Telegram Serverless** correr (ou lance-o à mão). Sem o segredo o workflow termina sem erro e não publica. O job faz `tgcloud fetch` antes do `push`, porque um runner novo não traz o estado da última publicação.
5. O Mini App está em [https://app9273090491.tgcloud.ai/](https://app9273090491.tgcloud.ai/). Esse URL já está em `tgcloud/lib/publico.js`, por isso o `/start` mostra «Abrir Kinguila». No BotFather, o Menu Button (texto `Taxas`) deve apontar para o mesmo endereço.
6. O workflow aplica as tabelas com `npx tgcloud migrate --safe`. Se o comando pedir confirmação, corra `npx tgcloud migrate` uma vez na sua máquina, depois de `npx tgcloud login`.

Sem `TGCLOUD_TOKEN` não dá para fazer `tgcloud run` nem `push` a partir daqui. Os testes locais cobrem a recolha, a cache e os comandos.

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
npm run ingest      # uma passagem real às fontes; escreve data/
npm run sync:motor  # regenera tgcloud/lib/motor.js a partir de shared/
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
3. URL: `https://app9273090491.tgcloud.ai/`

Em alternativa, guarde o token do BotFather como segredo do repositório e deixe o workflow fazê-lo:

1. **Settings → Secrets and variables → Actions → New repository secret**.
2. Nome: `TELEGRAM_BOT_TOKEN`. Valor: o token. Não o ponha no git, no README nem num issue.
3. **Actions → Menu do Telegram → Run workflow**. O URL por omissão já é o do Mini App no Telegram. O Pages (`https://stalinesatola.github.io/kinguila/`) fica só para abrir no browser.

O script chama `setChatMenuButton` e `setMyCommands`. Não escreve o token nos logs.

### 3. Antes de divulgar

A API da AngoCâmbio não é documentada. Convém pedir autorização de uso informativo a `suporte@angocambio.com`, com o nome do projecto e a atribuição da fonte. Se o acesso for recusado, os cartões que dependem dela deixam de actualizar e o BNA oficial continua.

## Horário da ingestão

`0 5-20 * * *` em UTC: das **06:00 às 21:00** em Luanda (UTC+1, sem horário de Verão), ao minuto 0 de cada hora. Cada corrida identifica-se com o User-Agent `Kinguila/0.1`, espera no máximo 15 segundos por pedido e não repete um pedido falhado.

`data/taxas.json` actualiza a hora da verificação em todas as corridas. `data/historico/AAAA-MM.json` só ganha uma linha quando compra, venda ou a data da fonte mudam. As horas da AngoCâmbio vêm sem fuso; tratamo-las como hora de Luanda.

## Aviso mostrado na app

> As taxas são indicativas e podem estar desactualizadas. A taxa do BNA é a de referência oficial. As taxas de bancos comerciais, casas de câmbio e kinguila são, em primeiro lugar, estimativas calculadas sobre essa taxa, com margens fixas calibradas em 2 de Dezembro de 2026 a partir do boletim público da AngoCâmbio. Se o BNA não responder, mostram-se os valores publicados pela AngoCâmbio e a fonte fica indicada. Não constituem oferta de transacção. Em Angola, o câmbio deve ser feito apenas em instituições autorizadas pelo BNA. A comercialização de moeda por entidades não credenciadas é ilegal.

## Testes

Os testes em `tests/` usam respostas gravadas em `tests/fixtures/` (recolha de 3 de Dezembro de 2026). A CI (`lint`, testes e build) corre em cada pull request e não fala com as fontes.
