<p align="center">
  <img src="extension/img/128px.png" alt="Allets Ebook Downloader" width="96" height="96" />
</p>

<h1 align="center">Allets Ebook Downloader</h1>

<p align="center">
  <strong>Extensão Chromium (Manifest V3) para baixar livros em EPUB e PDF, além de vídeos e legendas em plataforma de aprendizado online.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Manifest-V3-2563EB?style=for-the-badge" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Vers%C3%A3o-1.2.0-10B981?style=for-the-badge" alt="Versão 1.2.0" />
  <img src="https://img.shields.io/badge/Formatos-EPUB%20%7C%20PDF-1E3A8A?style=for-the-badge" alt="Formatos EPUB e PDF" />
  <img src="https://img.shields.io/badge/Licen%C3%A7a-MIT-0EA5E9?style=for-the-badge" alt="Licença MIT" />
</p>

---

## Sobre o Projeto

O **Allets Ebook Downloader** é uma extensão leve, 100% local e livre de rastreamento que permite salvar livros de leitura online tanto no formato **EPUB** quanto em **PDF vetorial de alta qualidade**, diretamente pelo navegador (Google Chrome, Microsoft Edge, Brave e outros baseados em Chromium).

---

## Funcionalidades

- **Escolha entre EPUB e PDF**: clique no ícone da extensão na barra lateral do leitor para abrir o seletor de formato.
- **PDF vetorial nativo (Chromium `Page.printToPDF`)**:
  - Texto 100% nítido, selecionável e pesquisável (não é print/imagem borrada).
  - Capítulos montados na ordem oficial do arquivo `.opf` (`<spine>`).
  - Imagens, SVGs, CSS e fontes embutidos automaticamente no documento.
  - Links internos entre capítulos, cabeçalho com título do livro, numeração de páginas e marcadores (sumário do PDF).
  - Estilos de impressão otimizados para livros técnicos (página A4, quebra por capítulo e quebra de linha automática em blocos de código `<pre>` para não cortar código nas margens).
  - Streaming por chunks via Offscreen Document para suportar livros extensos sem limite de tamanho.
- **Fallback automático para impressão**: caso o ambiente não suporte geração automática via `chrome.debugger` (ex.: Firefox), a extensão abre o livro formatado em uma nova aba e aciona a janela **"Salvar como PDF"** (`Ctrl+P`).
- **Cache em memória por livro**: após baixar um livro em **EPUB**, você pode gerar o **PDF** (ou vice-versa) instantaneamente sem baixar os capítulos novamente.
- **Vídeos e legendas**: suporte a download de aulas em vídeo e legendas em páginas de cursos compatíveis.
- **Histórico no popup**: acompanhe os arquivos baixados com selos de formato (**PDF**, **EPUB**, resolução) e atalho para abrir na pasta.
- **Privacidade total**: zero telemetria, zero conexões com servidores de terceiros e sem telas de doação.

---

## Instalação (Chrome / Edge / Brave)

1. Clone este repositório ou baixe o código clicando em **Code → Download ZIP** e extraia em uma pasta no seu computador:
   ```bash
   git clone https://github.com/alletsc/allets-ebook-downloader.git
   ```
2. Abra a página de extensões do seu navegador:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Ative a opção **Modo do desenvolvedor** (*Developer mode*) no canto superior direito.
4. Clique em **Carregar sem compactação** (*Load unpacked*).
5. Selecione a pasta **`extension/`** dentro do repositório clonado/extraído.

---

## Como Usar

1. Acesse um livro na plataforma de leitura com sua conta autenticada.
2. Clique no ícone azul de livro com seta verde na barra lateral direita da página.
3. Escolha o formato desejado: **EPUB** ou **PDF**.
4. Aguarde o indicador circular de progresso concluir o download dos capítulos e a geração do arquivo.
5. O arquivo `.epub` ou `.pdf` será salvo automaticamente na sua pasta de **Downloads**.

> **Nota sobre o aviso do navegador ao gerar PDF:** durante os segundos em que o Chromium renderiza o PDF via `Page.printToPDF`, o navegador exibe brevemente a barra superior *"Allets Ebook Downloader começou a depurar este navegador"*. Isso é comportamento padrão da API nativa de PDF do Chrome e desaparece automaticamente assim que o download inicia.

---

## Estrutura do Projeto

```text
allets-ebook-downloader/
├── extension/                       # Pasta carregável no Chrome (Load unpacked)
│   ├── manifest.json                # Configuração Manifest V3
│   ├── background.min.js            # Service worker (downloads + Page.printToPDF via CDP)
│   ├── contentscript.min.js         # UI na página, seletor EPUB/PDF e cache de capítulos
│   ├── epub.min.js                  # Coleta de metadados, lista de arquivos e montagem EPUB
│   ├── pdf.js                       # Montador HTML/CSS auto-contido para exportação em PDF
│   ├── offscreen.html               # Documento offscreen (Manifest V3) para montar Blob PDF
│   ├── offscreen.js                 # Receptor de chunks base64 → Blob URL
│   ├── frontend.min.js              # Componentes de progresso, toasts e modal de vídeos
│   ├── common.min.js                # Utilitários compartilhados
│   ├── api.min.js                   # Requisições da API de cursos
│   ├── kaltura_functions.min.js     # Integração com streams de vídeo/legendas
│   ├── fflate.js                    # Compactação ZIP para criação de EPUB
│   ├── wa.min.js                    # Bridge de dados para páginas de cursos
│   ├── myonlinelearningdownloader.css
│   ├── toast.css
│   ├── fonts/                       # Fontes do popup
│   ├── img/                         # Ícones da extensão (SVG e PNG 16/48/128px)
│   └── popup/                       # Interface do popup (histórico de downloads)
├── CHANGELOG.md                     # Histórico de versões
├── LICENSE                          # Licença MIT
└── README.md                        # Documentação do projeto
```

---

## Permissões Utilizadas

| Permissão | Finalidade |
| :--- | :--- |
| `downloads` | Salvar os arquivos `.epub`, `.pdf`, vídeos e legendas na pasta de Downloads do usuário e abrir sua localização pelo popup. |
| `storage` | Armazenar localmente o histórico de arquivos baixados exibido no popup da extensão. |
| `debugger` | Acionar o comando nativo `Page.printToPDF` do Chromium em uma aba temporária para gerar PDFs vetoriais de alta qualidade. |
| `offscreen` | Montar os chunks do PDF gerado em um `Blob` no Manifest V3 (onde Service Workers não possuem `URL.createObjectURL`). |

---

## Aviso Legal

Esta extensão destina-se exclusivamente ao **uso pessoal e educacional** de conteúdos aos quais o usuário já possui acesso legítimo por meio de sua própria assinatura ativa. Respeite os direitos autorais e os termos de uso das plataformas e editoras.

---

## Autor

Desenvolvido e mantido por **Allets** ([@alletsc](https://github.com/alletsc)).
