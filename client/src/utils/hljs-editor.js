import hljs from 'highlight.js/lib/common'
import scala from 'highlight.js/lib/languages/scala'
import latex from 'highlight.js/lib/languages/latex'

hljs.registerLanguage('scala', scala)
hljs.registerLanguage('latex', latex)

export default hljs
