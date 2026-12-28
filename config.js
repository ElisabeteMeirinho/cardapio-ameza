// Homologação: configuração pública do SDK web; acesso protegido por Auth e Firestore Rules.
window.AMEZA_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAQEcjT5MlYlJNl7_5HYELmt1LFkTNUmos', authDomain: 'ameza-homologacao.firebaseapp.com',
  projectId: 'ameza-homologacao', appId: '1:442557977413:web:5e42df2fb56b2ae98da42c', messagingSenderId: '442557977413'
};
window.AMEZA_LOCAL_EMULATOR = ['localhost','127.0.0.1'].includes(location.hostname);
if (window.AMEZA_LOCAL_EMULATOR) window.AMEZA_FIREBASE_CONFIG = {
  apiKey:'demo-local-key',authDomain:'localhost',projectId:'demo-ameza',appId:'demo-ameza-local'
};
