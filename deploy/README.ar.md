# نشر نظام دانيا بيبرس

الإعداد مخصص لخادم Linux يستخدم systemd وPython 3.10 أو أحدث مع بيانات المناطق الزمنية. يعمل التطبيق بدون مكتبات Python إضافية. يصل الفريق إلى التطبيق عبر عنوان HTTPS ويستخدم حسابات الموظفين. إعداد Caddy مثال لخادم عليه Caddy واسم نطاق يشير إليه. يمكنك استخدام خدمة HTTPS خاصة موجودة أصلاً وتوجيهها إلى منفذ التطبيق المحلي.

## إعداد التشغيل

1. ثبّت ملفات المشروع في `/opt/dania-reservations` بصلاحية كتابة لحساب إدارة الخادم فقط. استبعد مجلد `data` وأي ملفات تجريبية.
2. أنشئ حساب نظام مخصصاً باسم `dania` ومجلد بيانات خاصاً به. عيّن أول حساب مديرة من الطرفية قبل بدء الخدمة. يطلب النظام كلمة المرور تفاعلياً.

   ```sh
   sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin dania
   sudo install -d -m 0700 -o dania -g dania /var/lib/dania-reservations
   sudo -u dania sh -c 'umask 077; exec /usr/bin/python3 /opt/dania-reservations/server.py --db /var/lib/dania-reservations/bookings.sqlite3 --create-admin dania-admin'
   ```

3. ثبّت وحدات التشغيل والنسخ الاحتياطي. شغّل النسخة الفعلية من دون `--demo`. يقبل كل وضع قاعدة البيانات المخصصة له فقط.

   ```sh
   cd /opt/dania-reservations
   sudo install -m 0644 deploy/dania-reservations.service deploy/dania-backup.service deploy/dania-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now dania-reservations.service
   curl -fsS http://127.0.0.1:3000/healthz
   sudo systemctl start dania-backup.service
   sudo systemctl enable --now dania-backup.timer
   systemctl list-timers dania-backup.timer
   ```

4. وجّه بوابة HTTPS إلى `127.0.0.1:3000`. عند استخدام ملف Caddy المرفق، عيّن `DANIA_HOSTNAME` لاسم النطاق في بيئة خدمة Caddy وأضف الملف إلى إعدادها. اختبر الدخول من أجهزة الفرعين باستخدام عنوان HTTPS، ثم راجع الحسابات والصلاحيات قبل إدخال بيانات العملاء.

## النسخ الاحتياطي والاسترجاع

المؤقت ينشئ نسخة كل يوم الساعة **02:30 فجراً بتوقيت عمّان** في `/var/lib/dania-reservations/backups`. يتحقق السكربت من سلامة SQLite والعلاقات بين السجلات قبل أن ينشر الملف. ملفات النسخ تُنشأ بصلاحية `0600`. احتفظ بنسخ مشفّرة على تخزين منفصل عن الخادم، لأن النسخة المحلية تتأثر بفقدان الخادم نفسه. اضبط مدة الاحتفاظ والمراقبة عند اختيار الاستضافة.

لمراجعة نتيجة النسخ:

```sh
sudo systemctl status dania-backup.service
sudo journalctl -u dania-backup.service -n 20
```

اختبر الاسترجاع إلى اسم جديد باستخدام `backup.py --restore SOURCE DESTINATION`. يحافظ على البيانات والحسابات وينهي الجلسات في النسخة المسترجعة. جرّب الدخول والتحقق من الحجوزات والدفعات والمخزون على نسخة معزولة قبل استبدال قاعدة التشغيل. عند الاسترجاع الفعلي، أوقف الخدمة أولاً واحتفظ بقاعدة البيانات الحالية وأي ملفات SQLite المرافقة لها قبل تبديل المسار. يمكن إعادة الخدمة من دون التأثير على النسخة الاحتياطية الأصلية.
