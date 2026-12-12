@FR-101 @FR-102 @FR-103
Feature: Transparent recorded emissions
  Scenario Outline: Equivalent supported units produce the same saved result
    Given an active illustrative electricity factor of "0.42"
    When the company records "<quantity>" "<unit>" for "2026-12"
    Then the saved calculation is "420" kilograms and "0.42" tonnes
    And its input, factor, formula, source, assumptions and reporting month can be inspected

    Examples:
      | quantity | unit |
      | 1000     | kWh  |
      | 1        | MWh  |
