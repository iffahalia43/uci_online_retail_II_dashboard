import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class CleanRetail {
    private static String extractYearMonth(String dateStr) {
        if (dateStr == null) return null;
        String s = dateStr.trim();
        if (s.isEmpty()) return null;
        // Handles formats like "1/12/2010 8:26" or "2010-12-01 08:26:00"
        String datePart = s.split("\\s+")[0];
        if (datePart.contains("/")) {
            String[] p = datePart.split("/");
            if (p.length == 3) {
                int month = Integer.parseInt(p[0].trim());
                int year = Integer.parseInt(p[2].trim());
                if (month >= 1 && month <= 12 && year > 1900) {
                    return String.format(Locale.US, "%04d-%02d", year, month);
                }
            }
        } else if (datePart.contains("-")) {
            String[] p = datePart.split("-");
            if (p.length == 3) {
                int year = Integer.parseInt(p[0].trim());
                int month = Integer.parseInt(p[1].trim());
                if (month >= 1 && month <= 12 && year > 1900) {
                    return String.format(Locale.US, "%04d-%02d", year, month);
                }
            }
        }
        return null;
    }

    public static void main(String[] args) throws Exception {
        String inFile = "online_retail_II.csv";
        String outFile = "clean_retail.txt";
        long rawRows = 0;
        long cleanRows = 0;

        try (BufferedReader br = new BufferedReader(
                new InputStreamReader(new FileInputStream(inFile), StandardCharsets.ISO_8859_1));
             BufferedWriter bw = new BufferedWriter(
                new OutputStreamWriter(new FileOutputStream(outFile), StandardCharsets.UTF_8))) {

            String line;
            boolean isHeader = true;
            while ((line = br.readLine()) != null) {
                rawRows++;
                if (isHeader) {
                    isHeader = false;
                    continue;
                }
                if (line.trim().isEmpty()) continue;

                String[] cols = line.split(",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)", -1);
                if (cols.length < 8) continue;

                String invoice = cols[0].replace("\"", "").trim();
                String stockCode = cols[1].replace("\"", "").trim();
                String desc = cols[2].replace("\"", "").replaceAll("[|\\t\\r\\n]+", " ").trim();
                String qtyStr = cols[3].replace("\"", "").trim();
                String dateStr = cols[4].replace("\"", "").trim();
                String priceStr = cols[5].replace("\"", "").trim();
                String custId = cols[6].replace("\"", "").trim();
                String country = cols[7].replace("\"", "").replaceAll("[|\\t\\r\\n]+", " ").trim();

                if (invoice.isEmpty() || invoice.startsWith("C") || invoice.startsWith("c")) continue;
                if (desc.isEmpty() || custId.isEmpty() || country.isEmpty()) continue;

                String ym = extractYearMonth(dateStr);
                if (ym == null) continue;

                try {
                    double qty = Double.parseDouble(qtyStr);
                    double price = Double.parseDouble(priceStr);
                    if (qty <= 0 || price <= 0) continue;

                    double revenue = Math.round(qty * price * 100.0) / 100.0;
                    bw.write(invoice + "|" + stockCode + "|" + desc + "|" + qtyStr + "|" +
                             ym + "|" + priceStr + "|" + custId + "|" + country + "|" +
                             String.format(Locale.US, "%.2f", revenue));
                    bw.newLine();
                    cleanRows++;
                } catch (NumberFormatException ignored) {
                }
            }
        }

        System.out.println("Raw rows: " + rawRows);
        System.out.println("Clean rows: " + cleanRows);
    }
}
