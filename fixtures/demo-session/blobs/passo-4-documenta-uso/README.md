# Utilitário de datas PT-BR

Pequeno pacote TypeScript para interpretar datas brasileiras no formato
`DD/MM/AAAA` e transformar o resultado em ISO (`AAAA-MM-DD`).

## Instalação local

Este exemplo é usado dentro de um projeto Node.js com ESM nativo.
Copie os arquivos de `src/` para o seu projeto e rode os testes com:

```bash
node --test src/parse-data.test.ts
```

## Uso básico

```ts
import { parseDataPtBr } from './src/parse-data.ts';

const resultado = parseDataPtBr('08/07/2026');

console.log(resultado.iso); // 2026-07-08
```

## Regras aceitas

- Dias e meses podem ter um ou dois dígitos.
- Espaços antes ou depois das barras são normalizados.
- Datas inexistentes, como `31/02/2026`, geram erro.
- A saída ISO sempre usa UTC para evitar variação por fuso local.

## Funções disponíveis

| Função | Descrição |
| --- | --- |
| `parseDataPtBr` | Converte uma data brasileira em `Date`, ISO e componentes. |
| `isDataPtBr` | Retorna `true` quando a entrada é uma data válida. |
| `diferencaEmDias` | Calcula o intervalo em dias entre duas datas válidas. |
| `normalizarDataEntrada` | Remove espaços extras e normaliza separadores. |

## Decisões de implementação

O parser não aceita formatos ambíguos, como `2026-07-08`, porque a proposta é
validar entradas digitadas por usuários brasileiros. A normalização é separada
do parser para manter os erros previsíveis e facilitar testes isolados.

## Próximos passos

- Adicionar suporte opcional para meses por extenso.
- Publicar o pacote com exemplos de integração em formulários.
- Documentar mensagens de erro customizadas por aplicação.
