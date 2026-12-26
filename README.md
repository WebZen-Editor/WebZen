# Gölge Dosyası — 3D Dedektiflik Oyunu

## Çalıştırma
Bu proje Three.js ES modules kullandığı için `index.html` dosyasını doğrudan `file://` üzerinden açmak yerine yerel web sunucusuyla çalıştırın.

### Windows
1. ZIP'i çıkarın.
2. Klasör içinde `BASLAT.bat` dosyasına çift tıklayın.
3. Tarayıcıda `http://localhost:8000` açılır.

Python kurulu değilse VS Code Live Server veya başka bir statik HTTP sunucusu kullanabilirsiniz.

### Android
Proje klasörünü Android kod editörüne aktarın ve yerel sunucu özelliğiyle `index.html` dosyasını yayınlayın. Telefonda tarayıcıdan sunucu adresini açın.

## Kontroller
- Fare/touch: sahnedeki nesnelere dokunarak incele.
- Sürükle: kamerayı döndür.
- WASD: kamera hedefini hareket ettir.
- Sol araç çubuğu: vaka, defter, kanıtlar ve şüpheliler panelleri.

## Teknoloji ve varlıklar
- Three.js 0.160.0 (CDN)
- GLB ofis modelleri ve Kenney karakter modelleri projeye eklenmiştir.
- Oyun arayüzü Türkçedir.

## Not
Bu sürüm oynanabilir bir prototiptir. Şüpheli ifadeleri, kanıt toplama ve sahne geçişleri temel oyun döngüsünü oluşturur. Geliştirme için yeni vakalar, ses, animasyonlar ve daha ayrıntılı kanıt zincirleri eklenebilir.
