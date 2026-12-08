import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { preloadAssets } from './ui/assets';

// 첫 화면이 뜨는 동안 게임 이미지를 미리 받아 둔다
void preloadAssets();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
