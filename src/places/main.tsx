import { createRoot } from 'react-dom/client';
import 'modern-normalize/modern-normalize.css';
import '@blueprintjs/core/lib/css/blueprint.css';
import { ExplorePlaces } from './ExplorePlaces';

createRoot(document.getElementById('root')!).render(<ExplorePlaces />);
