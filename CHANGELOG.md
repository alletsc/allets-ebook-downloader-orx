# Changelog

Todas as alterações notáveis deste projeto estão documentadas neste arquivo.

## [1.2.0] - 2026-12-02

### Adicionado
- **Download em PDF nativo** além de **EPUB**, com seletor de formato diretamente no leitor do livro.
- **Módulo `pdf.js`**: monta o livro completo na ordem canônica do `.opf` (`<spine>`), incorpora imagens, SVGs, CSS e fontes em `data:` URIs, preserva links internos entre capítulos e aplica estilos de impressão otimizados (A4, quebra por capítulo, blocos de código sem corte lateral).
- **Motor nativo Chromium (`Page.printToPDF`)** em `background.min.js` + documento `offscreen.html`/`offscreen.js` com streaming por chunks (`IO.read`) para suportar livros grandes sem estourar limites de memória ou IPC.
- **Fallback automático** para pré-visualização de impressão (`window.print()`) caso o `chrome.debugger` não esteja disponível (ex.: Firefox).
- **Cache em memória por livro**: permite exportar EPUB e PDF na sequência sem baixar novamente os capítulos e imagens.
- **Novo conjunto de ícones** (`myonlinelearningdownloader_logo.svg`, `16px.png`, `48px.png`, `128px.png`).
- **Selos de formato (`PDF` / `EPUB`)** na lista de downloads do popup.
- **Assinatura `Allets`** no manifesto, popup, menu de seleção e janelas de download.

### Corrigido
- **Resolução resiliente de ID do livro**: corrige `Cannot convert undefined or null to object` quando `initialStoreData.appState.tableOfContents` não está presente, fazendo fallback automático para o identificador na URL (`/library/view/<slug>/<id>/`), campos alternativos e fallback `urn:orm:book:` → `urn:orm:article:`.
- **`wa.min.js`**: encapsulado em IIFE com trava anti-duplicação, eliminando `Uncaught SyntaxError: Identifier 'failureCount' has already been declared`.
- **`contentscript.min.js`**: removidos intervalos de polling obsoletos e listener `async`, eliminando `Uncaught Error: Extension context invalidated.` e avisos de canal de mensagem fechado.
- **`background.min.js`**: tratamento de `chrome.runtime.lastError` em todas as chamadas de abas e downloads.

### Removido
- Telas, botões, toasts e download automático de `donate.txt`.
- Conexões externas de telemetria e notificações (`my-chrome-extensions.com`) e permissões não utilizadas (`alarms`, `notifications`).
- Diretório reservado `_metadata` e `update_url` para carregamento limpo como extensão descompactada.
