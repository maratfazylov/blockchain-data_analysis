require("dotenv").config();
if (
  !/^https?:\/\//.test(process.env.SEPOLIA_RPC_URL || "") ||
  !/^0x[0-9a-f]{64}$/i.test(process.env.PRIVATE_KEY || "")
) {
  console.error(
    "Для Sepolia заполните SEPOLIA_RPC_URL и PRIVATE_KEY (0x и 64 символа hex) в .env. Для локального запуска используйте npm run deploy:localhost.",
  );
  process.exit(1);
}
