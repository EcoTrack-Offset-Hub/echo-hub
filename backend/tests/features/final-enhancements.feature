@FR-103
Feature: Final enhancement acceptance boundaries
  Scenario Outline: Reject quantities and incompatible units
    Given an active illustrative electricity factor of "0.42"
    When the company submits invalid quantity "<quantity>" and unit "<unit>"
    Then a meaningful validation error is returned
    Examples:
      | quantity | unit |
      | 0        | kWh  |
      | -2       | kWh  |
      | NaN      | kWh  |
      | 1        | L    |

@FR-104
  Scenario: Actual saved totals and missing periods
    Given an active illustrative electricity factor of "0.42"
    And saved activity across two months and an empty intervening month
    When the company opens the monthly history
    Then the history uses saved totals and marks the missing month

@FR-106 @FR-107 @NFR-206
  Scenario: Purchase updates portfolio and replay does not deduct twice
    Given a purchasable demonstration project with "10" tonnes
    When the purchaser requests "1.25" tonnes
    Then one purchase is recorded with "8.75" tonnes remaining
    When the same purchase intention is retried
    Then one purchase is recorded with "8.75" tonnes remaining
    When the purchaser downloads the purchase document
    Then a PDF is generated from the authorized purchase

@FR-106 @NFR-209
  Scenario: Competing requests cannot oversell or duplicate one intention
    Given the disposable PostgreSQL concurrency harness
    When competing customers attempt to oversell limited inventory
    Then the real PostgreSQL harness proves stock and request uniqueness
