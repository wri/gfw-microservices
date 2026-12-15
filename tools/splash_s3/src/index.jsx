/**
 * Standalone entry point for the S3-hosted splash page.
 *
 * Reuses the exact same React component and MUI theme as the webserver so the
 * static page cannot drift from the server-rendered one. Only the mount point
 * and the CSS asset differ from `apps/webserver/src/client/splash/index.js`.
 */
import { render } from 'react-dom';

import { ThemeProvider } from '../../../apps/webserver/src/client/styles/ThemeProvider';
import Splash from '../../../apps/webserver/src/client/splash/js/components/Splash';
import './splash.css';

const App = () => (
  <ThemeProvider>
    <Splash />
  </ThemeProvider>
);

render(<App />, document.getElementById('splash-mount'));
