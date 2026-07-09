# Schema de sessão v1

Este documento descreve o contrato congelado de `session.json` v1. A fonte executável continua sendo `src/shared/session-schema.ts`; este arquivo existe para leitura humana e revisão.

## Raiz

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `schemaVersion` | literal `1` | Versão do contrato. Qualquer mudança incompatível exige migração explícita. |
| `gerador` | string | Identificação do gerador, hoje `code-replay@0.1.0`. |
| `criadoEm` | string ISO 8601 | Data/hora em que a sessão foi montada. |
| `repo` | objeto | Metadados do repositório de origem. |
| `fonte` | objeto | Origem dos passos: commits, shadow, misto ou fixture. |
| `passos` | array de `Passo` | Sequência exibida no replay. |

## `repo`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `nome` | string | Nome do repositório. |
| `raiz` | string | Caminho absoluto normalizado com `/`. |
| `branch` | string | Branch resolvida no momento da montagem. |

## `fonte`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `tipo` | `commits` \| `shadow` \| `misto` \| `fixture` | Tipo de origem da sessão. |
| `ref` | string | Ref principal usada para montar a sessão, como `HEAD` ou `refs/replay/<id>`. |
| `base` | string | Base usada para o intervalo, como `HEAD~10` ou o SHA base da sessão shadow. |

## `passos[]`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | string | Identificador estável do passo; normalmente SHA do commit/snapshot. |
| `indice` | inteiro >= 0 | Posição do passo na sequência. |
| `tipo` | `commit` \| `snapshot` | Origem individual do passo. |
| `autor` | string | Autor do commit ou `gravador` para snapshots. |
| `quando` | string ISO 8601 | Data/hora do passo. |
| `mensagem` | string ou `null` | Mensagem do commit ou nota associada ao snapshot. |
| `stats` | objeto | Contadores agregados de arquivos e linhas. |
| `arquivos` | array de `Arquivo` | Arquivos alterados no passo. |
| `anotacao` | `Anotacao` ou `null` | Narrativa gerada por IA ou fallback mecânico. |

## `stats`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `arquivos` | inteiro >= 0 | Quantidade de arquivos alterados. |
| `adicoes` | inteiro >= 0 | Linhas adicionadas. |
| `remocoes` | inteiro >= 0 | Linhas removidas. |

## `arquivos[]`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `caminho` | string | Caminho atual do arquivo no repo. |
| `caminhoAnterior` | string ou `null` | Caminho anterior em renames. |
| `status` | `M` \| `A` \| `D` \| `R` | Modificado, adicionado, deletado ou renomeado. |
| `binario` | boolean | Indica arquivo binário. |
| `linguagem` | string | Linguagem usada para destaque de sintaxe. |
| `hunks` | array de `Hunk` | Trechos de diff. Pode ser vazio para arquivo binário ou caso sem hunk textual. |
| `linhasDestaque` | array de pares `[inicio, fim]` | Intervalos 1-based destacados no arquivo novo. |
| `marcadoresRemocao` | array de objetos | Marcadores visuais para remoções sem linha nova equivalente. |

## `hunks[]`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `velhoInicio` | inteiro >= 0 | Linha inicial no arquivo antigo. |
| `velhoLinhas` | inteiro >= 0 | Quantidade de linhas no arquivo antigo. |
| `novoInicio` | inteiro >= 0 | Linha inicial no arquivo novo. |
| `novoLinhas` | inteiro >= 0 | Quantidade de linhas no arquivo novo. |
| `linhas` | array de `LinhaDiff` | Linhas de contexto, adição e remoção. |

## `linhas[]`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `tipo` | `ctx` \| `add` \| `del` | Contexto, linha adicionada ou linha removida. |
| `texto` | string | Conteúdo da linha sem prefixo de diff. |

## `marcadoresRemocao[]`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `apos` | inteiro >= 0 | Linha do arquivo novo após a qual o marcador de remoção deve aparecer. |

## `anotacao`

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `resumo` | string até 140 caracteres | Resumo curto para leitura rápida. |
| `o_que_mudou` | string | Explicação objetiva da mudança. |
| `por_que` | string | Motivação inferida ou declarada. |
| `risco` | `baixo` \| `medio` \| `alto` | Classificação de risco. |
| `risco_motivo` | string | Justificativa da classificação. |
| `impacto` | string | Impacto provável da mudança. |
| `categoria` | `feature` \| `fix` \| `refactor` \| `config` \| `test` \| `docs` \| `style` \| `chore` | Categoria do passo. |
| `provider` | string | Provider que gerou a anotação, como `codex`, `claude` ou `none`. |
| `model` | string | Modelo declarado pelo provider. |
| `geradaEm` | string ISO 8601 | Data/hora da geração da anotação. |

## Exemplo mínimo válido

```json
{
  "schemaVersion": 1,
  "gerador": "code-replay@0.1.0",
  "criadoEm": "2026-07-08T12:00:00.000Z",
  "repo": {
    "nome": "meu-repo",
    "raiz": "C:/projetos/meu-repo",
    "branch": "main"
  },
  "fonte": {
    "tipo": "commits",
    "ref": "HEAD",
    "base": "HEAD~1"
  },
  "passos": [
    {
      "id": "abc123",
      "indice": 0,
      "tipo": "commit",
      "autor": "Yuri",
      "quando": "2026-07-08T12:01:00.000Z",
      "mensagem": "docs: atualiza README",
      "stats": {
        "arquivos": 1,
        "adicoes": 1,
        "remocoes": 0
      },
      "arquivos": [
        {
          "caminho": "README.md",
          "caminhoAnterior": null,
          "status": "M",
          "binario": false,
          "linguagem": "markdown",
          "hunks": [
            {
              "velhoInicio": 1,
              "velhoLinhas": 1,
              "novoInicio": 1,
              "novoLinhas": 2,
              "linhas": [
                {
                  "tipo": "ctx",
                  "texto": "# Meu Repo"
                },
                {
                  "tipo": "add",
                  "texto": "Descrição curta."
                }
              ]
            }
          ],
          "linhasDestaque": [[2, 2]],
          "marcadoresRemocao": []
        }
      ],
      "anotacao": null
    }
  ]
}
```
