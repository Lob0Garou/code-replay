# Replay de estudo orientado a produto

## Objetivo

Transformar cada commit do Code Replay em uma aula curta e verificavel para o proprio desenvolvedor. A leitura deve começar pelo valor entregue ao produto e permitir aprofundamento progressivo ate os arquivos e trechos que materializam esse valor.

O resultado precisa responder, nesta ordem:

1. Qual problema ou necessidade motivou o commit?
2. Qual capacidade de produto passou a existir?
3. Como o fluxo se comportava antes e como passa a se comportar?
4. Quem ou qual operacao se beneficia?
5. Quais regras de negocio foram implementadas?
6. O que permanece fora do escopo ou incompleto?
7. Onde cada afirmacao pode ser confirmada no codigo?
8. Como validar a entrega?

## Publico e criterio de sucesso

O usuario principal e o autor ou mantenedor do codigo estudando a propria entrega. Nao e uma tela executiva para stakeholders nem um substituto para code review.

A experiencia e bem-sucedida quando o usuario consegue explicar o commit em linguagem de produto, navegar ate a implementacao que sustenta cada explicacao e distinguir claramente fatos observados de inferencias.

## Alternativas consideradas

### 1. Apenas aumentar os quatro cards atuais

Reescrever `O que mudou`, `Por que importa`, `Onde revisar` e `Risco` com textos maiores seria a menor alteracao. Foi descartada porque mistura produto, arquitetura, evidencia e validacao em blocos genericos, tornando a leitura longa e pouco didatica.

### 2. Alterar o contrato v1 de anotacao

Adicionar todos os novos campos diretamente a `Anotacao` permitiria uma estrutura rica dentro da sessao. Foi descartada porque o contrato v1 esta explicitamente congelado e a mudanca exigiria migracao de schema, fixtures, cache e consumidores.

### 3. Camada de estudo separada com aprofundamento progressivo

Esta e a abordagem escolhida. Um guia de estudo opcional e associado ao identificador do passo sem modificar a sessao v1. A tela usa o guia rico quando disponivel e mantem compatibilidade com anotacoes antigas. A explicacao geral e orientada a produto; a explicacao por arquivo conecta arquitetura, responsabilidade e evidencia.

## Experiencia de leitura

### Nivel 1: entendimento do produto

O topo do commit deixa de ser uma grade de resumos genericos e passa a exibir:

- **Entrega em uma frase:** resultado concreto do commit.
- **Problema resolvido:** necessidade observavel ou lacuna atacada.
- **Capacidade criada:** o que o sistema passa a permitir.
- **Fluxo antes e depois:** mudanca de comportamento em duas colunas curtas.
- **Impacto operacional:** pessoa, equipe, integracao ou processo beneficiado.
- **Regras de negocio:** invariantes e decisoes encontradas no codigo.
- **Limites atuais:** o que nao foi entregue, depende de outro componente ou continua simulado.
- **Como validar:** testes existentes e verificacoes manuais relevantes.

Os tres primeiros blocos ficam sempre visiveis. Regras, limites e validacao ficam em uma area expansivel chamada `Aprofundar entendimento`, evitando uma parede de texto.

### Nivel 2: entendimento tecnico por arquivo

Cada item da lista de arquivos apresenta, alem de nome e delta:

- papel no commit;
- camada arquitetural ou natureza do artefato;
- responsabilidade principal;
- relacao com a capacidade de produto;
- pontos concretos para observar no diff;
- nivel de relevancia para o estudo: principal, suporte ou prova.

Ao selecionar um arquivo, um painel curto aparece antes do codigo com `Por que este arquivo existe neste commit` e `O que aprender aqui`. O codigo continua sendo a evidencia final e permanece navegavel como hoje.

### Nivel 3: conexoes do commit

Uma secao compacta organiza os arquivos em um fluxo de implementacao, quando houver evidencia suficiente. Exemplo: `Dominio -> Persistencia -> Configuracao -> Migracao -> Testes`. A ordem nao deve ser inventada apenas pela extensao do arquivo; ela e formada por caminhos, nomes, imports, tipos e conteudo do diff.

## Modelo de informacao

O guia de estudo sera um sidecar opcional, indexado por `passoId`, fora do `session-schema.ts`. Ele tera estes grupos:

- `produto`: entrega, problema, capacidade, antes, depois, impacto;
- `negocio`: regras e limites;
- `validacao`: testes encontrados e verificacoes recomendadas;
- `arquivos`: papel, camada, responsabilidade, relevancia, explicacao e evidencias;
- `conexoes`: sequencia conceitual entre arquivos;
- `metadados`: origem, modelo, data e cobertura da analise.

Cada afirmacao relevante inclui:

- `texto`;
- `confianca`: confirmada ou inferida;
- `evidencias`: caminhos e, quando possivel, linhas ou simbolos.

Nao sera usada a categoria `suposta`. Quando nao houver base suficiente, o campo deve declarar que o commit nao fornece evidencia para aquela conclusao.

## Geracao e compatibilidade

A analise rica usa mensagem do commit, estatisticas, caminhos e diff textual. Artefatos gerados continuam fora do corpo principal enviado ao analisador, mas permanecem contabilizados.

O prompt orienta o analisador a:

- priorizar comportamento de produto e regras observaveis;
- explicar termos tecnicos quando forem essenciais;
- citar evidencias do proprio commit;
- separar fato de inferencia;
- declarar limites e integracoes simuladas;
- evitar contexto empresarial nao presente no repositorio.

Se o guia rico ainda estiver carregando, a anotacao v1 atual permanece visivel. Se a IA estiver indisponivel, a interface oferece uma leitura mecanica honesta: classifica arquivos, mostra a cadeia arquitetural inferivel e informa que problema, impacto e fluxo de produto nao puderam ser confirmados. O fallback nao simula profundidade.

## Componentes e responsabilidades

- **Gerador do guia:** monta a entrada, solicita a analise e valida a resposta estruturada.
- **Schema do guia:** valida o sidecar sem tocar no contrato v1.
- **Presenter:** converte guia rico ou fallback em um modelo estavel para a interface.
- **ProductCommitOverview:** apresenta entrega, problema, capacidade e fluxo.
- **StudyDetails:** apresenta regras, limites e validacao sob demanda.
- **FileStudyCard:** resume papel, camada e relevancia de cada arquivo.
- **FileLearningPanel:** contextualiza o arquivo selecionado antes do diff.
- **ImplementationFlow:** mostra conexoes apenas quando sustentadas por evidencias.

Cada componente recebe dados preparados; a UI nao deve interpretar livremente o diff.

## Estados e falhas

- **Carregando:** manter a anotacao v1 e indicar que o guia aprofundado esta sendo preparado.
- **Disponivel:** substituir progressivamente os blocos genericos pelo guia de estudo.
- **IA indisponivel:** mostrar fallback mecanico identificado como tal.
- **Resposta invalida:** descartar o sidecar invalido, registrar o erro e preservar a sessao v1.
- **Evidencia insuficiente:** declarar a insuficiencia no campo correspondente.
- **Commit grande:** informar cobertura parcial quando o diff enviado tiver sido truncado.

Nenhuma falha da camada de estudo deve impedir a visualizacao do replay ou do codigo.

## Testes

- validacao do novo schema e rejeicao de confianca ou referencias invalidas;
- geracao do prompt com exigencia de produto, limites e evidencias;
- presenter com guia completo, parcial, carregando e fallback mecanico;
- classificacao deterministica de arquivos por camada e relevancia;
- renderizacao dos blocos de produto e expansao do aprofundamento;
- selecao de arquivo sincronizada com o painel de aprendizado e o diff;
- compatibilidade com sessoes v1 ja gravadas;
- garantia de que falha no guia nao bloqueia o replay;
- lint e build completos da interface.

## Fora do escopo

- alterar `session-schema.ts` ou migrar o contrato v1;
- avaliar qualidade de produto alem do que o commit comprova;
- substituir testes, code review ou documentacao funcional;
- gerar diagramas de arquitetura para toda a base;
- editar o repositorio analisado;
- publicar automaticamente conclusoes ou relatorios.

## Decisao final

A experiencia adotara divulgacao progressiva: produto primeiro, implementacao depois e codigo como evidencia. A camada de estudo sera opcional e separada do contrato congelado, com fallback honesto e rastreabilidade das afirmacoes. Essa estrutura maximiza profundidade para estudo sem sacrificar objetividade ou confiabilidade.
