export class MessageBox {
    constructor(els, onCancel) {
        this.els = els;
        this.onCancel = onCancel;
        this.els.messageOverlay.addEventListener('click', (e) => this.handleClick(e));
    }
    handleClick(e) {
        const target = e.target;
        const button = target.closest('button[data-action]');
        if (!button)
            return;
        const action = button.dataset.action;
        if (action === 'stop')
            this.onCancel();
        else if (action === 'close-error')
            this.hide();
    }
    show(type, message) {
        const { messageBox, messageActions } = this.els;
        messageBox.replaceChildren();
        messageActions.replaceChildren();
        const p = document.createElement('p');
        p.textContent = message;
        if (type === 'loading') {
            const spinner = document.createElement('div');
            spinner.className = 'spinner';
            messageBox.appendChild(spinner);
            const stopBtn = document.createElement('button');
            stopBtn.textContent = 'Cancel';
            stopBtn.className = 'cancel-btn';
            stopBtn.dataset.action = 'stop';
            messageActions.appendChild(stopBtn);
        }
        else if (type === 'error' || type === 'offline') {
            const icon = document.createElement('i');
            icon.className = 'fas fa-exclamation-triangle';
            messageBox.appendChild(icon);
            messageBox.style.backgroundColor = '#cc3333';
            const okBtn = document.createElement('button');
            okBtn.textContent = 'OK';
            okBtn.dataset.action = 'close-error';
            messageActions.appendChild(okBtn);
        }
        else if (type === 'online') {
            const icon = document.createElement('i');
            icon.className = 'fas fa-wifi';
            messageBox.appendChild(icon);
            setTimeout(() => this.hide(), 1500);
        }
        messageBox.appendChild(p);
        if (messageActions.childElementCount > 0) {
            messageBox.appendChild(messageActions);
        }
        this.els.messageOverlay.classList.add('visible');
    }
    hide() {
        this.els.messageOverlay.classList.remove('visible');
        this.els.messageBox.style.backgroundColor = '';
        this.els.messageActions.replaceChildren();
    }
}
