import { useEffect, useRef, useState } from 'react'
import { readAsset } from '../../services/attachments'
import { fileSize } from '../../utils/attachments'
import { itemTitle } from '../../utils/items'
import Icon from '../Icon'

async function loadPdf(blob) {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/build/pdf.mjs'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  return pdf.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false })
}

// Only fetch documents near the viewport. Release the PDF worker when a card scrolls away.
export default function PdfPreview({ item, owner, readPdf, blob, initialPage = 1 }) {
  const root = useRef(null)
  const canvas = useRef(null)
  const swipe = useRef(null)
  const original = useRef(null)
  const [pdf, setPdf] = useState(null)
  const [page, setPage] = useState(initialPage)
  const [failed, setFailed] = useState(false)
  const [visible, setVisible] = useState(!!blob)
  const expanded = !!blob
  useEffect(() => {
    if (expanded) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '250px',
    })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [expanded])
  useEffect(() => {
    if (!visible) return
    let disposed = false
    let task
    async function load() {
      const source = blob || (await readAsset(owner, item.asset, 'original'))
      if (disposed) return
      original.current = source
      task = await loadPdf(source)
      if (disposed) {
        task.promise.catch(() => {})
        return task.destroy()
      }
      const doc = await task.promise
      if (!disposed) {
        setPage((n) => Math.min(n, doc.numPages))
        setPdf(doc)
      }
    }
    setFailed(false)
    load().catch(() => {
      if (!disposed) setFailed(true)
    })
    return () => {
      disposed = true
      original.current = null
      task?.destroy()
      setPdf(null)
    }
  }, [owner, item?.asset, blob, visible])
  useEffect(() => {
    if (!pdf) return
    let disposed = false
    let render
    async function draw() {
      const sheet = await pdf.getPage(page)
      if (disposed) return
      const node = canvas.current
      const { width, height } = sheet.getViewport({ scale: 1 })
      const viewport = sheet.getViewport({
        scale: (expanded ? 1250 : 340) / Math.max(width, height),
      })
      node.width = viewport.width
      node.height = viewport.height
      render = sheet.render({ canvasContext: node.getContext('2d'), viewport })
      await render.promise
      if (!disposed) sheet.cleanup()
    }
    draw().catch(() => {
      if (!disposed) setFailed(true)
    })
    return () => {
      disposed = true
      render?.cancel()
    }
  }, [pdf, page, expanded])
  const count = pdf?.numPages
  function flip(dir) {
    if (!count) return
    setPage((n) => ((n - 1 + dir + count) % count) + 1)
  }
  return (
    <div ref={root} className={expanded ? 'document-reader' : 'document-card'}>
      <div
        className="paper-sheet"
        onTouchStart={(e) => (swipe.current = e.touches[0])}
        onTouchEnd={(e) => {
          if (!swipe.current) return
          const dx = e.changedTouches[0].clientX - swipe.current.clientX
          const dy = e.changedTouches[0].clientY - swipe.current.clientY
          if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy)) {
            flip(dx < 0 ? 1 : -1)
          }
          swipe.current = null
        }}
      >
        {pdf && !failed ? (
          <canvas ref={canvas} key={page} aria-label={'Page ' + page} />
        ) : (
          <Icon name="pdf" />
        )}
        {!expanded && (
          <button
            className="cover-open"
            aria-label="View PDF"
            onClick={() => readPdf({ page, file: original.current })}
          />
        )}
      </div>
      {!expanded && (
        <div className="document-info">
          <h3>
            <button className="card-open" onClick={() => readPdf({ page, file: original.current })}>
              {itemTitle(item)}
            </button>
          </h3>
          <small>PDF · {fileSize(item.size_bytes)}</small>
        </div>
      )}
      {count && !failed ? (
        <div className="page-controls">
          {count > 1 && (
            <button type="button" aria-label="Previous page" onClick={() => flip(-1)}>
              <Icon name="prev" />
            </button>
          )}
          <span aria-live="polite">
            {page} / {count}
          </span>
          {count > 1 && (
            <button type="button" aria-label="Next page" onClick={() => flip(1)}>
              <Icon name="next" />
            </button>
          )}
        </div>
      ) : (
        failed && <small>Preview unavailable</small>
      )}
    </div>
  )
}
