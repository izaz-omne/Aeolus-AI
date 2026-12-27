# Storm Risk, Losses Between Turbines, P50/P90 and Loan Cover

The AI advisor's report shows these numbers since 27 December 2026. They are a first check, not a bank study.

## Storm Risk (Climate Risk Agent)

For each sea square, AEOLUS counts the cyclones since 1980 that came within 100 km with winds of 64 knots or more (IBTrACS). 0 or 1 storm is low risk, 2 to 4 medium, 5 or more high. These limits are our own choice. The report also gives the chance of at least one such storm in 20 years. It counts the past and is not a forecast. More than 25 km from our sea map there is no storm number.

## Losses Between Turbines (Wake)

Behind a turbine the wind is slower. AEOLUS uses the Jensen (Park) wake model with the real turbine positions. The wake widens by 0.04 at sea and 0.075 on land for each metre. All wind directions count the same, because there is no measured wind rose. Other wind farms, cables and repairs are not included. The dashboard's main energy number does not include this loss; the report shows it as an extra number.

## P50, P75 and P90

P50 is reached in half of all cases, P90 in nine of ten. AEOLUS makes 500 draws from three doubts: the error of the AI correction on farms it had not seen, the wake loss (about a quarter up or down), and good or bad wind years (6 %). The last two are assumptions. The same site always gives the same answer.

## Why the AI Number Is Marked Unverified

On farms it had not seen, the AI correction has an R2 below 0.85, so the report marks it as unverified. Its average miss is smaller than that of plain physics (6.2 instead of 10.2 points of full power), but it does not explain well why one farm is better than another. To be careful, use the physics number.

## Loan Cover (DSCR)

DSCR is the money left in a year divided by the loan payment of that year. Banks often want 1.3 or more. AEOLUS assumes that 70 % of the cost is a loan at 9 % for 12 years. These are examples, not offers. DSCR, LCOE, NPV and IRR use the energy before the losses between turbines, so they are a little too good.
