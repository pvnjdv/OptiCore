import argparse
from pathlib import Path

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


# Pure numeric features (continuous or ordinal integers)
NUMERIC_FEATURES = [
    "Attendance",
    "Experience",
    "PerformanceRating",
    "Workload",
    "Tenure",
]

# Binary categorical features (Yes/No). Will be converted to 0/1 and treated as numeric.
BINARY_CATEGORICAL_FEATURES = ["LeaveFrequency"]

# Multi-value categorical features. Will be one-hot encoded.
CATEGORICAL_FEATURES = ["Department"]

TARGET_REGRESSION = "PerformanceScore"
TARGET_CLASSIFICATION = "Attrition"

# Fallback mappings for datasets that use alternate column names.
ALIAS_MAP = {
    "Experience": ["TotalWorkingYears"],
    "Tenure": ["YearsAtCompany"],
    "Workload": ["JobInvolvement"],
    "LeaveFrequency": ["OverTime"],
    "Attendance": ["WorkLifeBalance"],
    "PerformanceScore": ["PerformanceRating"],
}


def load_dataset(csv_path: Path) -> pd.DataFrame:
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset not found at {csv_path}")
    return pd.read_csv(csv_path)


def build_preprocessor(numeric_features, categorical_features) -> ColumnTransformer:
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )

    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, numeric_features),
            ("cat", categorical_pipeline, categorical_features),
        ]
    )


def _resolve_column(df: pd.DataFrame, logical_name: str) -> str:
    if logical_name in df.columns:
        return logical_name
    for alias in ALIAS_MAP.get(logical_name, []):
        if alias in df.columns:
            print(f"Using '{alias}' as a proxy for missing '{logical_name}'.")
            return alias
    return ""


def split_features_targets(df: pd.DataFrame):
    """
    Extract and prepare features and targets from the dataset.
    
    - Resolves column names using ALIAS_MAP
    - Converts binary Yes/No categorical to 0/1 before preprocessing
    - Separates numeric and categorical features
    """
    # Resolve numeric feature columns
    resolved_numeric = []
    for name in NUMERIC_FEATURES:
        resolved = _resolve_column(df, name)
        if not resolved:
            raise ValueError(f"Dataset missing required numeric column: {name}")
        resolved_numeric.append(resolved)

    # Resolve binary categorical features (Yes/No columns)
    resolved_binary_categorical = []
    for name in BINARY_CATEGORICAL_FEATURES:
        resolved = _resolve_column(df, name)
        if not resolved:
            raise ValueError(f"Dataset missing required binary categorical column: {name}")
        resolved_binary_categorical.append(resolved)

    # Resolve multi-value categorical features
    resolved_categorical = []
    for name in CATEGORICAL_FEATURES:
        resolved = _resolve_column(df, name)
        if not resolved:
            raise ValueError(f"Dataset missing required categorical column: {name}")
        resolved_categorical.append(resolved)

    # Resolve regression target
    resolved_regression = _resolve_column(df, TARGET_REGRESSION)
    if not resolved_regression:
        raise ValueError(f"Dataset missing required regression target column: {TARGET_REGRESSION}")

    # Resolve classification target
    resolved_attrition = _resolve_column(df, TARGET_CLASSIFICATION)
    if not resolved_attrition:
        raise ValueError(f"Dataset missing required classification target column: {TARGET_CLASSIFICATION}")

    # Extract features and targets
    features = df[resolved_numeric + resolved_binary_categorical + resolved_categorical].copy()
    y_regression = df[resolved_regression].copy()
    y_classification = df[resolved_attrition].copy()

    # Convert classification target (Yes/No → 1/0)
    if y_classification.dtype == object:
        y_classification = y_classification.replace({"Yes": 1, "No": 0})

    # Convert numeric features to float
    for col in resolved_numeric:
        if features[col].dtype == object:
            features[col] = pd.to_numeric(features[col], errors="coerce")
        else:
            features[col] = features[col].astype(float)

    # Convert binary categorical features (Yes/No → 0/1) BEFORE preprocessing
    for col in resolved_binary_categorical:
        normalized = features[col].astype(str).str.strip().str.lower()
        binary_map = {"yes": 1, "y": 1, "no": 0, "n": 0}
        features[col] = normalized.map(binary_map)
        features[col] = pd.to_numeric(features[col], errors="coerce")

    # Merge binary categorical into numeric features (now they're numeric 0/1)
    resolved_numeric_final = resolved_numeric + resolved_binary_categorical

    return features, y_regression, y_classification, resolved_numeric_final, resolved_categorical


def main() -> None:
    parser = argparse.ArgumentParser(description="Preprocess HR dataset")
    parser.add_argument(
        "--csv",
        default="/home/sakshi/vsCode/MajorProject/backend/datasets/Employee-Attrition.csv",
        help="Path to the HR dataset CSV",
    )
    parser.add_argument(
        "--test-size",
        type=float,
        default=0.2,
        help="Test split ratio",
    )
    parser.add_argument(
        "--random-state",
        type=int,
        default=42,
        help="Random seed for reproducibility",
    )
    args = parser.parse_args()

    df = load_dataset(Path(args.csv))
    X, y_reg, y_cls, resolved_numeric_final, resolved_categorical = split_features_targets(df)

    X_train, X_test, y_reg_train, y_reg_test, y_cls_train, y_cls_test = train_test_split(
        X,
        y_reg,
        y_cls,
        test_size=args.test_size,
        random_state=args.random_state,
        stratify=y_cls,
    )

    preprocessor = build_preprocessor(resolved_numeric_final, resolved_categorical)
    X_train_processed = preprocessor.fit_transform(X_train)
    X_test_processed = preprocessor.transform(X_test)

    print("Preprocessing complete ✓")
    print(f"Train shape: {X_train_processed.shape}")
    print(f"Test shape: {X_test_processed.shape}")
    print(f"Regression target train/test: {y_reg_train.shape}, {y_reg_test.shape}")
    print(f"Classification target train/test: {y_cls_train.shape}, {y_cls_test.shape}")
    print(f"\nNumeric features: {len(resolved_numeric_final)}")
    print(f"Categorical features: {len(resolved_categorical)}")
    print(f"Total features after encoding: {X_train_processed.shape[1]}")


if __name__ == "__main__":
    main()
