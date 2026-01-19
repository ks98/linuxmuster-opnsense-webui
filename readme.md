# Linuxmuster Webui Plugin lmn_opnsense

Dieses Projekt ist ein Plugin, das eine Integration mit OPNsense verbessert.

## Funktionen

1. **Captive Portal Sitzungen**  
   - Auflisten: Anzeige aller oder gefilterter aktiver Sitzungen (Suchbegriff, Zone).  
   - Pagination: Blättern bei größeren Listen.  
   - Session-Trennung: Einzelne Sitzungen oder alle Sessions eines Benutzers beenden.

2. **Voucher-Verwaltung**  
   - Erstellen von neuen Vouchercodes mit zeitlich begrenzter Gültigkeit (z.B. 4 Stunden).  
   - Ein Ablaufdatum kann konfiguriert werden (z.B. 30 Tage).  
   - CSV-Export der neu erstellten Voucher (inkl. Passwort).  
   - Manuelles Ablaufenlassen (expire) einzelner Voucher.  
   - Löschen aller Voucher einer Gruppe.


## Installation
