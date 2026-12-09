import { Component, type ReactNode } from 'react';
export class AppBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main
          style={{
            maxWidth: 430,
            margin: '0 auto',
            padding: 24,
            fontFamily: 'system-ui',
            color: '#23493f',
          }}
        >
          <h1>Chưa hiển thị được giao diện</h1>
          <p>Vui lòng tải lại ứng dụng để tiếp tục.</p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: 14,
              border: 0,
              borderRadius: 12,
              background: '#087f72',
              color: '#fff',
            }}
          >
            Tải lại ứng dụng
          </button>
        </main>
      );
    return this.props.children;
  }
}
