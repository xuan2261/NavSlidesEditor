import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import TemplateSlideThumbnail from './TemplateSlideThumbnail'

describe('TemplateSlideThumbnail', () => {
  it('renders slide background and trusted text content', () => {
    render(
      <TemplateSlideThumbnail
        width={320}
        height={180}
        slide={{
          background: { type: 'color', color: '#123456' },
          elements: [
            {
              id: 'title',
              type: 'text',
              x: 10,
              y: 20,
              width: 200,
              height: 60,
              content: '<strong>Template Title</strong>',
            },
          ],
        }}
      />
    )

    expect(screen.getByTestId('template-slide-thumbnail').style.backgroundColor).toBe(
      'rgb(18, 52, 86)'
    )
    expect(screen.getByText('Template Title')).toBeTruthy()
  })

  it('renders fallback labels for lightweight non-text elements', () => {
    render(
      <TemplateSlideThumbnail
        slide={{
          elements: [
            { id: 'chart', type: 'chart', x: 0, y: 0, width: 100, height: 80 },
            { id: 'table', type: 'table', x: 110, y: 0, width: 100, height: 80 },
          ],
        }}
      />
    )

    expect(screen.getByText('Chart')).toBeTruthy()
    expect(screen.getByText('Table')).toBeTruthy()
  })

  it('sanitizes text HTML, image src, and background image URLs', () => {
    const { container } = render(
      <TemplateSlideThumbnail
        slide={{
          background: { type: 'image', image: 'javascript:alert(1)' },
          elements: [
            {
              id: 'xss-text',
              type: 'text',
              x: 0,
              y: 0,
              width: 200,
              height: 60,
              content:
                '<p onclick="alert(1)">Safe text</p><script>window.pwn=1</script><img src="x" onerror="alert(2)"/><a href="javascript:alert(3)">Click</a>',
            },
            {
              id: 'xss-img',
              type: 'image',
              x: 0,
              y: 70,
              width: 100,
              height: 60,
              src: 'javascript:alert(4)',
            },
            {
              id: 'safe-img',
              type: 'image',
              x: 110,
              y: 70,
              width: 100,
              height: 60,
              src: '/uploads/preview.png',
            },
          ],
        }}
      />
    )

    const frame = screen.getByTestId('template-slide-thumbnail')
    expect(frame.style.backgroundImage).toBe('')
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('[onclick], [onerror]')).toBeNull()
    expect(container.querySelector('a')?.getAttribute('href')).toBe('#')
    expect(screen.getByText('Safe text')).toBeTruthy()

    const images = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src')
    )
    expect(images).not.toContain('javascript:alert(4)')
    expect(images).toContain('/uploads/preview.png')
  })

  it('rejects CSS url breakout payloads in background images while allowing safe image URLs', () => {
    const { rerender } = render(
      <TemplateSlideThumbnail
        slide={{
          background: { type: 'image', image: 'https://example.test/bg.png);background:red' },
          elements: [],
        }}
      />
    )
    expect(screen.getByTestId('template-slide-thumbnail').style.backgroundImage).toBe('')

    rerender(
      <TemplateSlideThumbnail
        slide={{
          background: { type: 'image', image: '/uploads/template-bg.png' },
          elements: [],
        }}
      />
    )
    expect(screen.getByTestId('template-slide-thumbnail').style.backgroundImage).toContain(
      '/uploads/template-bg.png'
    )
  })
})
