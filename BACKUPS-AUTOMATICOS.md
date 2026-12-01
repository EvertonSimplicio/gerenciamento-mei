# Backups locais e no iCloud
O aplicativo em uso fica em D:\Meus Apps\gerenciamento-mei.
O banco em uso fica em .data/mei.sqlite, dentro do projeto.
Às 22h e ao entrar no Windows, a tarefa executa os backups locais e os backups do iCloud.
Cada destino mantém 30 cópias diárias e 12 mensais, verificadas pelo SQLite.
O destino no iCloud fica em Meus Apps/Backup do disco D/gerenciamento-mei.
A rotina também atualiza o código do aplicativo e a cópia de recuperação .data/mei.sqlite nessa pasta.
O controle e o log ficam em .data/backup-controle, no aplicativo em uso.
Para criar uma cópia agora, execute python backup_automatico.py --force.
O iCloud para Windows precisa estar configurado. O envio para a nuvem depende da sincronização concluir.
Para recuperar, copie Backup do disco D para uma pasta local e siga LEIA PRIMEIRO.txt.
