const dialog = document.getElementById('reserveren');
const form = dialog.querySelector('form');
const status = dialog.querySelector('[role="status"]');

for (const trigger of document.querySelectorAll('[data-open-reservation]')) {
  trigger.addEventListener('click', () => {
    status.textContent = '';
    dialog.showModal();
  });
}

dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});

dialog.querySelector('[data-confirm]').addEventListener('click', () => {
  const data = new FormData(form);
  const count = Number(data.get('aantal'));
  status.textContent = `Demo: ${count} ${count === 1 ? 'plaats' : 'plaatsen'} voor ${data.get('voorstelling')}. Er is niets gereserveerd of verstuurd.`;
});
