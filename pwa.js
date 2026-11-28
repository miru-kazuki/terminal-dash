// --- TERMINAL DASH PWA INSTALL & SERVICE WORKER ---
(() => {
    const installButton = document.getElementById("btnInstall");
    let deferredInstallPrompt = null;

    const isStandalone = () =>
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        window.navigator.standalone === true;

    if (installButton) {
        if (isStandalone()) {
            installButton.hidden = true;
        }

        installButton.addEventListener("click", async () => {
            if (isStandalone()) {
                installButton.hidden = true;
                return;
            }

            if (!deferredInstallPrompt) {
                alert("Untuk memasang TERMINAL DASH:\\n1. Pastikan dibuka melalui Google Chrome.\\n2. Tekan menu titik tiga (⋮).\\n3. Pilih 'Install app' atau 'Tambahkan ke layar utama'.\\n\\nJika opsi belum muncul, muat ulang halaman setelah beberapa saat dan pastikan website memakai HTTPS.");
                return;
            }

            deferredInstallPrompt.prompt();
            await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            installButton.hidden = true;
        });
    }

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        deferredInstallPrompt = event;
        if (installButton && !isStandalone()) installButton.hidden = false;
    });

    window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        if (installButton) installButton.hidden = true;
    });

    // Register relatif terhadap lokasi project agar berfungsi di GitHub Pages /nama-repo/.
    if ("serviceWorker" in navigator && window.isSecureContext) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("./sw.js", { scope: "./" })
                .then((registration) => console.info("TERMINAL DASH service worker aktif:", registration.scope))
                .catch((error) => console.warn("Service worker gagal didaftarkan:", error));
        });
    }
})();
