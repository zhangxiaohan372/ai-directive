import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './index.css';
import 'katex/dist/katex.min.css';
import DossierBackground from './components/common/DossierBackground.vue';

const app = createApp(App);
app.component('DossierBackground', DossierBackground);
app.use(router);
app.mount('#app');
