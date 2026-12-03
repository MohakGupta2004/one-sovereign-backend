import type { ApplicationData, NetWorth } from "../schemas/application";
import { roundCents } from "./fields";

// net worth = (properties + companies + other assets) − (mortgages + other liabilities)
export class NetWorthCalculator {
  calculate(data: ApplicationData): NetWorth {
    let propertyValues = 0;
    let mortgageBalances = 0;
    for (const property of data.properties_owned) {
      propertyValues += property.value || 0;
      for (const mortgage of property.mortgages) {
        mortgageBalances += mortgage.balance;
      }
    }

    let companyValues = 0;
    for (const company of data.companies) {
      companyValues += company.value || 0;
    }

    const totalAssets = propertyValues + companyValues + data.other_assets_total;
    const totalLiabilities = mortgageBalances + data.other_liabilities_total;
    return {
      value: roundCents(totalAssets - totalLiabilities),
      total_assets: roundCents(totalAssets),
      total_liabilities: roundCents(totalLiabilities),
    };
  }
}
