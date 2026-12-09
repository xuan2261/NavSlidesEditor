import * as Tabs from '@radix-ui/react-tabs'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import EditorHeader from '../components/editor/editor-header'
import QuickAccessToolbar from '../components/QuickAccessToolbar'
import RibbonHeaderBar from '../components/ribbon/ribbon-header-bar'
import TabBar from '../components/ribbon/tab-bar-with-scroll-and-icons'
import { HomeHeader } from '../pages/home/home-header'
import { HomeSidebar } from '../pages/home/home-sidebar'
import { useUIStore } from '../stores/ui-store'

const noop = () => {}
const setVi = () => act(() => useUIStore.getState().setUiLocale('vi'))
const role = (r, name) => screen.getByRole(r, { name })
const popup = (name) => role('menu', name).dataset.ribbonPopup
const tabBar = (
  <Tabs.Root value="home">
    <TabBar activeTab="home" />
  </Tabs.Root>
)
const reset = () => {
  localStorage.clear()
  act(() => {
    useUIStore.getState().setUiLocale('en')
    useUIStore.setState({
      activeTab: 'home',
      lastNonContextualTab: 'home',
      formatContext: { hasSelection: false, elementType: null },
    })
  })
}
beforeEach(reset)
afterEach(reset)

describe('Editor & Home chrome i18n', () => {
  it('translates EditorHeader in place', () => {
    const { rerender } = render(<EditorHeader isTemplate title="" onTitleChange={noop} />)
    expect(role('button', 'Back')).toBeTruthy()
    expect(screen.getByText('TEMPLATE')).toBeTruthy()
    expect(screen.getByPlaceholderText('Untitled Template')).toBeTruthy()
    setVi()
    expect(role('button', 'Quay lại')).toBeTruthy()
    expect(screen.getByText('MẪU')).toBeTruthy()
    expect(screen.getByLabelText('Tiêu đề bài thuyết trình')).toBeTruthy()
    expect(screen.getByPlaceholderText('Mẫu chưa đặt tên')).toBeTruthy()
    rerender(<EditorHeader isTemplate={false} title="" onTitleChange={noop} />)
    expect(screen.getByPlaceholderText('Bài thuyết trình chưa đặt tên')).toBeTruthy()
  })

  it('translates QuickAccessToolbar labels, errors, and shortcuts', () => {
    const { rerender } = render(<QuickAccessToolbar hasChanges saveStatus="error" />)
    expect(role('toolbar', 'Quick actions')).toBeTruthy()
    expect(role('button', 'Save failed: Unknown error').title).toBe('Save failed: Unknown error')
    expect(screen.getByText('Save failed')).toBeTruthy()
    setVi()
    expect(role('toolbar', 'Thao tác nhanh')).toBeTruthy()
    expect(role('button', 'Lưu thất bại: Lỗi không xác định').title).toBe(
      'Lưu thất bại: Lỗi không xác định'
    )
    expect(screen.getByText('Lưu thất bại')).toBeTruthy()
    expect(role('button', 'Thử lại').title).toBe('Lưu thất bại: Lỗi không xác định')
    expect(screen.getByTitle('Hoàn tác (Ctrl+Z)')).toBeTruthy()
    expect(screen.getByTitle('Làm lại (Ctrl+Y)')).toBeTruthy()
    rerender(<QuickAccessToolbar hasChanges />)
    expect(screen.getByTitle('Lưu (Ctrl+S)')).toBeTruthy()
  })

  it('translates RibbonHeaderBar actions while preserving data-ribbon-popup slugs', () => {
    render(<RibbonHeaderBar />)
    fireEvent.click(role('button', 'Share'))
    expect(popup('Share menu')).toBe('share-menu')
    expect(role('menuitem', 'Share Link')).toBeTruthy()
    setVi()
    expect(popup('Menu Chia sẻ')).toBe('share-menu')
    fireEvent.click(role('menuitem', 'Liên kết chia sẻ'))
    fireEvent.click(role('button', 'AI'))
    expect(popup('Menu AI')).toBe('ai-menu')
    fireEvent.click(role('menuitem', 'Viết nội dung AI'))
    fireEvent.click(role('button', 'Trình chiếu'))
    expect(popup('Menu Trình chiếu')).toBe('present-menu')
    expect(role('menuitem', 'Từ đầu (F5)')).toBeTruthy()
  })

  it('translates TabBar tabs and contextual formatLabels', () => {
    act(() => useUIStore.setState({ formatContext: { hasSelection: true, elementType: 'image' } }))
    const view = render(tabBar)
    expect(role('tab', 'Home')).toBeTruthy()
    expect(role('tab', 'Picture Format')).toBeTruthy()
    setVi()
    const viTabs = 'Trang đầu|Chèn|Thiết kế|Định dạng ảnh|Chuyển tiếp|Hoạt ảnh|Xem'.split('|')
    viTabs.forEach((label) => expect(role('tab', label)).toBeTruthy())
    act(() => useUIStore.setState({ formatContext: { hasSelection: true, elementType: 'text' } }))
    view.rerender(tabBar)
    expect(role('tab', 'Định dạng')).toBeTruthy()
  })

  it('translates HomeHeader search, theme toggle, settings, and new button', () => {
    render(<HomeHeader searchQuery="q" onSearchQueryChange={noop} theme="dark" />, {
      wrapper: MemoryRouter,
    })
    expect(screen.getByPlaceholderText('Search presentations...')).toBeTruthy()
    expect(role('button', 'New presentation')).toBeTruthy()
    setVi()
    expect(screen.getByPlaceholderText('Tìm kiếm bài thuyết trình...')).toBeTruthy()
    expect(role('button', 'Xóa tìm kiếm')).toBeTruthy()
    expect(role('button', 'Chuyển sang giao diện sáng')).toBeTruthy()
    expect(role('button', 'Cài đặt')).toBeTruthy()
    expect(role('button', 'Bài thuyết trình mới').textContent).toContain('Tạo mới')
  })

  it('translates HomeSidebar navigation and preserves import testids', () => {
    render(<HomeSidebar sidebarView="all" onSidebarViewChange={noop} trashCount={1} />, {
      wrapper: MemoryRouter,
    })
    expect(screen.getByText('All Presentations')).toBeTruthy()
    setVi()
    const items = [
      ...'Tất cả bài thuyết trình|Gần đây|Mẫu|Có sẵn|Mẫu của tôi|Kho mẫu'.split('|'),
      ...'Nhập tệp|Nhập PPTX|Nhập PDF|Nhập Markdown|Nhập dự án|Khám phá|Thùng rác'.split('|'),
    ]
    items.forEach((text) => expect(screen.getByText(text)).toBeTruthy())
    expect(screen.getByTestId('home-import-pptx-btn').textContent).toContain('Nhập PPTX')
    expect(screen.getByTestId('home-import-markdown-btn').textContent).toContain('Nhập Markdown')
  })
})
