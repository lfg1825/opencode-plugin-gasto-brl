# opencode-plugin-gasto-brl

Mostra o custo da sessão em **reais (BRL)** no OpenCode Desktop e no OpenCode CLI, junto do que o app já mostra.

- **Desktop — cabeçalho da sessão:** um selo `R$ 1,59` antes do botão nativo de uso (`28k · $0.28`).
- **Desktop — painel de contexto da sessão:** o valor em reais aparece ao lado do `US$ 0,28`.
- **CLI — rodapé da sessão:** `R$ 1,61` na linha de status, ao lado dos indicadores nativos (tokens, contexto).
- **Cotação ao vivo** USD→BRL da [AwesomeAPI](https://economia.awesomeapi.com.br/json/last/USD-BRL), buscada no
  processo principal do app, com cache de 30 minutos e fallback para a última cotação boa quando a rede falha.
- Sem chaves de API, sem telemetria: a única requisição externa é a cotação, pública e anônima.

## Instalação

Adicione ao `opencode.jsonc` **global** (`~/.config/opencode/opencode.jsonc`), para valer em todas as janelas do Desktop:

```jsonc
{
  "plugins": ["opencode-plugin-gasto-brl"]
}
```

ou pelo CLI:

```bash
opencode plugin add opencode-plugin-gasto-brl
```

Depois reinicie o OpenCode Desktop e reabra o CLI (`opencode`). O plugin aparece em **Settings › Extensions › Plugins**
no Desktop; no CLI, `opencode plugin list` mostra o pacote. A parte do CLI carrega automaticamente junto do
pacote — não precisa de configuração extra.

## Opções

Opcionalmente, use o formato com `options`:

```jsonc
{
  "plugins": [
    {
      "package": "opencode-plugin-gasto-brl",
      "options": {
        "showUsd": false,
        "contextTab": true,
        "iof": 0,
        "rate": 5.5
      }
    }
  ]
}
```

| Opção        | Padrão  | Efeito                                                      |
| ------------ | ------- | ----------------------------------------------------------- |
| `showUsd`    | `false` | Mostra também o dólar ao lado do real (`R$ 1,59 · US$ 0,28`). |
| `contextTab` | `true`  | Injeta o valor em reais no painel de contexto da sessão.     |
| `iof`        | `0`     | Percentual somado ao valor (ex.: `3.38` para o IOF do cartão). |
| `rate`       | —       | Cotação fixa. Quando presente, nenhuma requisição é feita.   |

Mudar as opções recarrega o plugin sozinho.

## Como funciona

O valor em dólar é lido do mesmo reativo que alimenta o indicador nativo do app (`US$ 0,28`), e multiplicado
pela cotação:

```
custo BRL = custo USD × cotação × (1 + iof / 100)
```

O painel de contexto é um componente nativo do app e não expõe slot de plugin; o valor em reais é inserido
ao lado do custo em dólar de forma tolerante — se o app mudar o layout, o plugin simplesmente não injeta nada.

## Limites conhecidos

- O valor é uma **estimativa**: não inclui spread cambial nem impostos além do `iof` configurado.
- **Planos por assinatura** reportam custo `0`, então o selo mostra `R$ 0,00`.
- Sem rede e sem cotação em cache, aparece `R$ —` em vez de um número errado.
- As APIs de GUI e TUI do OpenCode são experimentais: uma atualização do app pode exigir ajuste no plugin.

## Compatibilidade

- **Desktop:** construído e testado contra o OpenCode Desktop **2.2.7+** (`./gui-experimental`).
- **CLI:** testado contra o OpenCode CLI **2.4.5** (`./tui`). O TUI nativo não exibe custo em moeda —
  no terminal, o valor em reais é a própria informação de gasto.

Ambas as APIs são experimentais e podem mudar entre versões do OpenCode.

## Desenvolvimento

```bash
npm install
npm run build     # gera dist/gui-experimental.cjs
npm run watch     # rebuild contínuo: cada build recarrega a GUI nas janelas
npm run typecheck
```

Um plugin do OpenCode é um pacote com uma parte de servidor (`src/index.ts`, que declara o id) e uma parte de
GUI (`./gui-experimental`, o bundle que o Desktop carrega). Veja a
[documentação de plugins](https://opencode.ai/docs/plugins/).

---

## English

Shows the session cost in **Brazilian reais (BRL)** in OpenCode Desktop (session header + context panel) and in
the OpenCode CLI (footer status row). Live USD→BRL quote from AwesomeAPI (no API key), cached for 30 minutes
with stale-cache fallback. Install with `opencode plugin add opencode-plugin-gasto-brl` or add
`"plugins": ["opencode-plugin-gasto-brl"]` to your global `opencode.jsonc` and restart the app. The value is an
estimate (`USD × rate × (1 + iof)`); subscription plans report zero cost.

## Licença / License

[MIT](LICENSE)
