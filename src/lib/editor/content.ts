import { elementFromString, type Editor } from '@tiptap/core'
import { DOMParser, type Node as ProseMirrorNode } from '@tiptap/pm/model'

type MarkdownParserStorage = { markdown: { parser: { parse(markdown: string): string } } }

const BLOCK = /^(ADDRESS|BLOCKQUOTE|DD|DIV|DL|DT|H[1-6]|HR|LI|OL|P|PRE|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/

const isBlockBoundary = (node: ChildNode | null) =>
  node === null || (node.nodeType === 1 && BLOCK.test(node.nodeName))

/**
 * Newlines outside `<pre>` in markdown-it's HTML are of two kinds. Between
 * words they are soft line breaks, which Obsidian shows as line breaks: they
 * become `<br data-soft>`, written back as a plain newline. Next to a block
 * (`<li>item\n<ul>`) they are only layout, and must vanish.
 */
function softBreaksToLineBreaks(root: HTMLElement) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (/[\r\n]/.test(node.nodeValue ?? '') && !node.parentElement?.closest('pre')) texts.push(node as Text)
  }
  for (const node of texts) {
    let value = node.nodeValue ?? ''
    if (isBlockBoundary(node.previousSibling)) value = value.replace(/^[\r\n]+/, '')
    if (isBlockBoundary(node.nextSibling)) value = value.replace(/[\r\n]+$/, '')
    const lines = value.split(/\r?\n|\r/)
    const fragment = root.ownerDocument.createDocumentFragment()
    lines.forEach((line, index) => {
      if (index > 0) {
        const br = root.ownerDocument.createElement('br')
        br.setAttribute('data-soft', '')
        fragment.appendChild(br)
      }
      if (line) fragment.appendChild(root.ownerDocument.createTextNode(line))
    })
    node.replaceWith(fragment)
  }
}

/**
 * Markdown → document, keeping the spaces and tabs the writer typed.
 *
 * tiptap-markdown turns markdown into HTML and lets the browser's rules
 * collapse its whitespace, so `a   b` came back as `a b`, a tab in the middle
 * of a line as a space, and a leading tab (written `&#9;`) as nothing. Here
 * whitespace is preserved, and each soft line break is made explicit first.
 */
export function markdownToDoc(editor: Editor, markdown: string): ProseMirrorNode {
  const html = (editor.storage as unknown as MarkdownParserStorage).markdown.parser.parse(markdown)
  const dom = elementFromString(html)
  softBreaksToLineBreaks(dom)
  return DOMParser.fromSchema(editor.schema).parse(dom, { preserveWhitespace: true })
}

/**
 * Replaces the document without making it an undo step. Loading a note and
 * applying someone else's write (the agent CLI, another device) are not edits
 * of this writer: if they were, Ctrl+Z past the first keystroke would empty
 * the note, or take back the agent's change instead of one's own.
 */
export function setContentOutsideHistory(editor: Editor, markdown: string) {
  editor
    .chain()
    .setMeta('addToHistory', false)
    .setContent(markdownToDoc(editor, markdown).toJSON())
    .run()
}
