@FR-109
Feature: Monthly gross-emissions monitoring
  Scenario Outline: Warn at the configured monthly boundaries
    Given a monthly limit of "10" tonnes
    When recorded monthly gross emissions are "<gross>" tonnes
    Then the threshold status is "<status>"
    And the remaining allowance is "<remaining>" tonnes

    Examples:
      | gross | status   | remaining |
      | 7.99  | normal   | 2.01      |
      | 8     | warning  | 2         |
      | 10    | exceeded | 0         |
      | 12    | exceeded | -2        |
