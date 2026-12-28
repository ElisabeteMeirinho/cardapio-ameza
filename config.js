// Homologação: nunca utilizar as credenciais ou projeto de produção.
window.AMEZA_FIREBASE_CONFIG = {
  apiKey: 'PREENCHA_API_KEY_HML', authDomain: 'PREENCHA_AUTH_DOMAIN_HML',
  projectId: 'PREENCHA_PROJECT_ID_HML', appId: 'PREENCHA_APP_ID_HML'
};
window.AMEZA_LOCAL_EMULATOR = ['localhost','127.0.0.1'].includes(location.hostname);
if (window.AMEZA_LOCAL_EMULATOR) window.AMEZA_FIREBASE_CONFIG = {
  apiKey:'demo-local-key',authDomain:'localhost',projectId:'demo-ameza',appId:'demo-ameza-local'
};
