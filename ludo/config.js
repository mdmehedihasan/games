/* Online play goes through these message relays. The defaults are free PUBLIC TEST relays.
   Before a public launch, replace them with your own private relay, for example:
   window.RELAYS=[{url:'wss://YOUR-ADDRESS.emqxsl.com:8084/mqtt',username:'ludo',password:'YOUR-PASSWORD'}]; */
window.RELAYS=[{url:'wss://broker.emqx.io:8084/mqtt'},{url:'wss://broker.hivemq.com:8884/mqtt'},{url:'wss://mqtt.eclipseprojects.io:443/mqtt'}];
window.SUPPORT_EMAIL='mehedicsebu@gmail.com';
/* Where friends without the app can play. Used in invites. */
window.WEB_URL='https://game.techzooala.com/ludo/';
